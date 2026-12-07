// BL-29: one small SQLite «reports extract» per web user, built on the main PC from a snapshot of the club's
// database. The browser runs the app's own report code on it (electron/extractRpc.mjs), so for that user the 8
// report calls give exactly the app's results; and the file holds only what those calls read for that user
// (it leaves the club). Main process only.
//
// Steps (one connection; the snapshot is attached read-only and never written):
//   whitelisted tables / columns (EXTRACT_TABLES) and settings (EXTRACT_SETTINGS) → rows outside the user's groups
//   → tables / columns the user's calls never read → personal fields without «students.personal» → other
//   cashiers' names without «reports.salesAll» → activity rows the dashboard can't show → meta → VACUUM → close
//   → fsync → rename. A power cut leaves only `<outPath>.tmp*`, removed by the next build.
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const { writeMeta } = require('./extractMeta.mjs');
const { PERSONAL_FIELDS, anyStudentMenu, has, allowed } = require('./reportAccess.mjs');
const { createReportQueries, REPORT_API } = require('./reportQueries.mjs');
const { bindParams } = require('./extractRpc.mjs');
const { renameRetry, fsyncFile } = require('./safeFile');

// What the 8 report calls read (electron/reportQueries.mjs). groups.list returns `g.*` and the dashboard's
// activity `SELECT *`, so those two tables are whole.
const EXTRACT_TABLES = {
  groups: ['id', 'name', 'coach', 'schedule', 'monthly_fee', 'color', 'archived', 'created_at', 'coach_phone', 'assistant',
    'assistant_phone', 'version', 'championship'],
  students: ['id', 'first_name', 'last_name', 'patronymic', 'birth_date', 'birth_year', 'phone', 'address', 'document_no',
    'parent_name', 'parent_phone', 'parent_first_name', 'parent_last_name', 'parent_doc_no', 'parent_doc_issuer',
    'parent_doc_date', 'parent_ssn', 'parent_address', 'parent_email', 'parent_messenger', 'group_id', 'monthly_fee',
    'join_date', 'leave_date', 'status', 'inactive_reason', 'unilateral', 'medical_doc', 'category', 'contract_no',
    'service', 'coach', 'individual', 'version', 'created_at'],
  charges: ['id', 'student_id', 'kind', 'period', 'product_id', 'description', 'quantity', 'amount', 'due_date', 'status',
    'paid_at', 'method', 'note', 'paid_by', 'excused_by', 'hdm_receipt', 'hdm_at', 'hdm_fiscal', 'hdm_crn', 'hdm_code',
    'hdm_name', 'hdm_unit', 'hdm_full'],
  products: ['id', 'name'],
  attendance: ['id', 'student_id', 'date', 'status'],
  training_days: ['id', 'group_id', 'date'],
  individual_lessons: ['id', 'student_id', 'period', 'date'],
  contracts: ['id', 'number', 'student_id', 'status', 'contract_date', 'start_date', 'end_date', 'created_at'],
  student_notes: ['id', 'student_id', 'text'],
  activity_log: ['id', 'at', 'user', 'action', 'details', 'student_id', 'meta'],
};

// Settings the calls read: the features switches (activity log) and the holidays (fees in salesAnalysis).
const EXTRACT_SETTINGS = { keys: ['holidays'], prefixes: ['feature_'] };

// Who reads what: a table / column is kept when the user has any one of these ticks (admins: everything).
const STUDENT_READERS = ['students.view', 'payments.view', 'attendance.view', 'contracts.view', 'reports.view', 'reports.dashboard', 'reports.sales'];
const TABLE_NEEDS = {
  charges: ['payments.view', 'reports.view', 'reports.dashboard', 'reports.sales'],
  products: ['reports.view'],
  contracts: ['reports.view', 'reports.dashboard'],
  student_notes: ['students.view', 'payments.view', 'attendance.view', 'contracts.view', 'reports.view'],
  individual_lessons: ['reports.view', 'reports.dashboard'],
  activity_log: ['reports.dashboard'],
};
const COLUMN_NEEDS = {
  charges: {
    description: ['reports.view', 'reports.dashboard'],
    method: ['reports.view', 'reports.dashboard'],
    paid_by: ['reports.view', 'reports.dashboard'],
    hdm_receipt: ['reports.view', 'reports.dashboard', 'reports.sales'],
    hdm_at: ['reports.dashboard', 'reports.sales'],
    excused_by: ['payments.view', 'reports.view'],
    product_id: ['reports.view'], quantity: ['reports.view'], note: ['reports.view'], hdm_fiscal: ['reports.view'], hdm_crn: ['reports.view'],
    // «Վաճառքների վերլուծություն» only.
    hdm_code: ['reports.sales'], hdm_name: ['reports.sales'], hdm_unit: ['reports.sales'], hdm_full: ['reports.sales'],
  },
  // Money: the students list hides the fee without «payments.view»; the reports show it.
  students: { monthly_fee: ['payments.view', 'reports.view'] },
  // groups.list counts marked days only; the statuses are read by the reports and the dashboard.
  attendance: { status: ['reports.view', 'reports.dashboard'] },
};
// groups.list counts a group's active students: these students columns everyone's extract needs.
const STUDENT_BASE = ['id', 'group_id', 'status'];
// The only students columns the dashboard reads (dashboard.summary, dashboard.today.list), for users with none of the
// student-menu ticks, reports.view or reports.sales.
const STUDENT_DASHBOARD = [...STUDENT_BASE, 'first_name', 'last_name', 'individual', 'join_date', 'leave_date', 'unilateral'];

// A hidden, non-empty value: still «present» for the missing-documents report, never the value itself.
const PLACEHOLDER = '•';

const q = (name) => `"${String(name).replace(/"/g, '""')}"`;
const anyOf = (account, perms) => perms.some((p) => has(account, p));

// The snapshot as a read-only SQLite URI (Windows paths too).
function readOnlyUri(file) {
  let p = path.resolve(file).replace(/\\/g, '/');
  if (!p.startsWith('/')) p = `/${p}`;
  return `file://${p.replace(/%/g, '%25').replace(/\?/g, '%3f').replace(/#/g, '%23')}?mode=ro`;
}

// '2026-11-20T14:30:00' in the PC's local time (the club's).
function wallClock(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function adapterOf(db) {
  return {
    all: (sql, p) => db.prepare(sql).all(bindParams(sql, p)),
    one: (sql, p) => db.prepare(sql).get(bindParams(sql, p)),
    run: (sql, p) => db.prepare(sql).run(bindParams(sql, p)),
    fn: (name, f) => db.function(name, f),
  };
}

// A whitelisted table with the source's column types, primary key, unique constraints and indexes (speed; the row
// order comes from the queries' own ORDER BY ... id tie-breakers, not from plans), and its rows.
function copyTable(db, table, wanted) {
  const info = db.prepare(`PRAGMA src.table_info(${q(table)})`).all();
  const cols = info.filter((c) => wanted.includes(c.name));
  const keep = new Set(cols.map((c) => c.name));
  const pk = info.filter((c) => c.pk > 0).sort((a, b) => a.pk - b.pk).map((c) => c.name);
  const indexes = db.prepare(`PRAGMA src.index_list(${q(table)})`).all();
  const colsOf = (idx) => db.prepare(`PRAGMA src.index_info(${q(idx)})`).all().map((c) => c.name);
  const uniques = indexes.filter((i) => i.origin === 'u').sort((a, b) => a.seq - b.seq).reverse()
    .map((i) => colsOf(i.name)).filter((c) => c.length && c.every((n) => keep.has(n)));
  const defs = cols.map((c) => `${q(c.name)} ${c.type || ''}${pk.length === 1 && pk[0] === c.name ? ' PRIMARY KEY' : ''}`);
  if (pk.length > 1 && pk.every((n) => keep.has(n))) defs.push(`PRIMARY KEY (${pk.map(q).join(', ')})`);
  for (const u of uniques) defs.push(`UNIQUE (${u.map(q).join(', ')})`);
  db.exec(`CREATE TABLE main.${q(table)} (${defs.join(', ')})`);
  const list = cols.map((c) => q(c.name)).join(', ');
  db.exec(`INSERT INTO main.${q(table)} (${list}) SELECT ${list} FROM src.${q(table)} ORDER BY rowid`);
  for (const i of indexes.filter((x) => x.origin === 'c')) {
    const sql = db.prepare(`SELECT sql FROM src.sqlite_master WHERE type = 'index' AND name = ?`).get(i.name)?.sql;
    const names = colsOf(i.name);
    if (!sql || names.some((n) => n === null || !keep.has(n))) continue;
    try {
      db.exec(sql); // unqualified: made in main
    } catch {
      // a partial index on a column left out: the extract does without it
    }
  }
}

function copySettings(db) {
  db.exec('CREATE TABLE main.settings (key TEXT PRIMARY KEY, value TEXT)');
  const like = EXTRACT_SETTINGS.prefixes.map(() => `key LIKE ? ESCAPE '\\'`);
  const where = [`key IN (${EXTRACT_SETTINGS.keys.map(() => '?').join(', ')})`, ...like].join(' OR ');
  db.prepare(`INSERT INTO main.settings (key, value) SELECT key, value FROM src.settings WHERE ${where}`).run(
    ...EXTRACT_SETTINGS.keys,
    ...EXTRACT_SETTINGS.prefixes.map((p) => `${p.replace(/[\\%_]/g, (c) => `\\${c}`)}%`)
  );
}

// Only the user's groups: their groups, students and everything hanging off them (group-less students too).
function keepScope(db, account) {
  if (account.is_admin || !Array.isArray(account.groups)) return;
  db.exec('DELETE FROM students WHERE NOT in_scope(group_id)');
  db.exec('DELETE FROM groups WHERE NOT in_scope(id)');
}

// Rows whose student or group is gone, and products no kept payment names.
function dropOrphans(db) {
  for (const t of ['charges', 'attendance', 'individual_lessons', 'contracts', 'student_notes'])
    db.exec(`DELETE FROM ${t} WHERE student_id NOT IN (SELECT id FROM students)`);
  db.exec('DELETE FROM training_days WHERE group_id NOT IN (SELECT id FROM groups)');
  db.exec('DELETE FROM products WHERE id NOT IN (SELECT product_id FROM charges WHERE product_id IS NOT NULL)');
}

// Tables and columns none of the user's calls read.
function dropUnread(db, account) {
  for (const [table, perms] of Object.entries(TABLE_NEEDS)) if (!anyOf(account, perms)) db.exec(`DELETE FROM ${q(table)}`);
  const blank = (table, cols) => cols.length && db.exec(`UPDATE ${q(table)} SET ${cols.map((c) => `${q(c)} = NULL`).join(', ')}`);
  for (const [table, cols] of Object.entries(COLUMN_NEEDS))
    blank(table, Object.entries(cols).filter(([, perms]) => !anyOf(account, perms)).map(([c]) => c));
  let keep = null;
  if (!anyOf(account, STUDENT_READERS)) keep = STUDENT_BASE;
  else if (!anyOf(account, [...anyStudentMenu, 'reports.view', 'reports.sales'])) keep = STUDENT_DASHBOARD;
  if (keep) blank('students', EXTRACT_TABLES.students.filter((c) => !keep.includes(c)));
}

// Money keys of the activity meta (the app never shows them without «payments.view»; owner may reverse this rule).
const MONEY_KEYS = new Set(['amount', 'paid', 'price', 'fee', 'monthly_fee', 'sum', 'total', 'discount']);

// meta as JSON text -> the same without money keys at any depth (before / after objects too) and without the
// «changes» entries [field, old, new] of a money field; `ip` too when dropIp. Not JSON / not an object: null.
function cleanMeta(text, { money, dropIp }) {
  let v;
  try {
    v = JSON.parse(text);
  } catch {
    return null;
  }
  if (v === null || typeof v !== 'object') return null;
  const walk = (x, key) => {
    if (Array.isArray(x)) {
      const items = key === 'changes' && money ? x.filter((c) => !(Array.isArray(c) && MONEY_KEYS.has(String(c[0])))) : x;
      return items.map((i) => walk(i, null));
    }
    if (x && typeof x === 'object') {
      const o = {};
      for (const [k, val] of Object.entries(x)) if (!(money && MONEY_KEYS.has(k))) o[k] = walk(val, k);
      return o;
    }
    return x;
  };
  const out = walk(v, null);
  if (dropIp && !Array.isArray(out)) delete out.ip;
  return JSON.stringify(out);
}

// The activity meta of a non-admin: the web IP is never in it; without «payments.view» no money, and the text of
// charge.* / payment.* rows (it holds the amount) goes too.
function hideMoneyMeta(db, account) {
  const money = !has(account, 'payments.view');
  const dropIp = !account.is_admin;
  if (!money && !dropIp) return;
  db.function('clean_meta', (m) => (m == null ? null : cleanMeta(String(m), { money, dropIp })));
  db.exec('UPDATE activity_log SET meta = clean_meta(meta) WHERE meta IS NOT NULL'); // not JSON can't be checked: dropped
  if (money) db.exec(`UPDATE activity_log SET details = NULL WHERE action LIKE 'charge.%' OR action LIKE 'payment.%'`);
}

// Old / new values of changed fields (phone, ՀԾՀ, fee...) sit in the activity meta; the app blanks it in the dashboard
// without «students.personal». The only meta a call reads is the chargeId of payment rows (today.list's taken_at).
function hideActivityMeta(db, account) {
  if (!has(account, 'students.personal')) {
    db.exec(
      `UPDATE activity_log SET meta = CASE WHEN action IN ('charge.paid', 'charge.created_paid')
         THEN json_object('chargeId', json_extract(meta, '$.chargeId')) ELSE NULL END WHERE meta IS NOT NULL`
    );
  }
  hideMoneyMeta(db, account);
}

// Without «students.personal» the app blanks PERSONAL_FIELDS in every result; the file keeps only whether there was one.
function hidePersonal(db, account) {
  if (has(account, 'students.personal')) return;
  const cols = PERSONAL_FIELDS.filter((f) => EXTRACT_TABLES.students.includes(f));
  db.prepare(
    `UPDATE students SET ${cols.map((c) => `${q(c)} = CASE WHEN ${q(c)} IS NULL OR ${q(c)} = '' THEN ${q(c)} ELSE :ph END`).join(', ')}`
  ).run({ ph: PLACEHOLDER });
}

// Without «reports.salesAll» the app shows other cashiers' names only in «reports.list» («reports.view»).
function hideOtherCashiers(db, account, me) {
  if (has(account, 'reports.salesAll') || has(account, 'reports.view')) return;
  db.prepare('UPDATE charges SET paid_by = NULL WHERE paid_by IS NOT :me').run({ me });
}

// The activity rows the dashboard can show at `now`: its «Վերջին գործողությունները» (whole rows), and, for the
// payments «Այսօրվա վաճառքներ» can list this week, the moment each was taken (action, student, chargeId, at only).
function keepActivity(db, queries, env, account) {
  if (!allowed('dashboard.summary', {}, account)) return db.exec('DELETE FROM activity_log');
  const shown = queries['dashboard.summary']({}, env).activity.map((r) => r.id);
  const mine = !allowed('dashboard.today.list', { mine: false }, account);
  const charges = queries['dashboard.today.list']({ mine, date: 'week' }, env).rows.map((r) => r.id);
  db.exec('CREATE TEMP TABLE keep_act (id INTEGER PRIMARY KEY)');
  db.exec('CREATE TEMP TABLE week_charges (id INTEGER PRIMARY KEY)');
  const add = (t, ids) => ids.forEach((id) => db.prepare(`INSERT OR IGNORE INTO temp.${t} (id) VALUES (?)`).run(id));
  add('week_charges', charges);
  // The rows today.list's taken_at reads (same conditions as its subquery).
  const taken = db.prepare(
    `SELECT l.id FROM activity_log l JOIN charges c ON c.id = json_extract(l.meta, '$.chargeId') AND c.student_id = l.student_id
     WHERE l.action IN ('charge.paid', 'charge.created_paid') AND c.id IN (SELECT id FROM temp.week_charges)`
  ).all().map((r) => r.id);
  add('keep_act', taken);
  // Of those, the ones the dashboard doesn't list keep only what taken_at needs.
  db.exec(
    `UPDATE activity_log SET user = NULL, details = NULL, meta = json_object('chargeId', json_extract(meta, '$.chargeId'))
     WHERE id IN (SELECT id FROM temp.keep_act) AND id NOT IN (${shown.map(Number).join(', ') || '-1'})`
  );
  add('keep_act', shown);
  db.exec('DELETE FROM activity_log WHERE id NOT IN (SELECT id FROM temp.keep_act)');
  db.exec('DROP TABLE temp.keep_act');
  db.exec('DROP TABLE temp.week_charges');
}

function removeStale(outPath) {
  const dir = path.dirname(outPath);
  const prefix = `${path.basename(outPath)}.tmp`;
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir) : []) if (f.startsWith(prefix)) fs.rmSync(path.join(dir, f), { force: true });
}

// The rename itself on disk; Windows can't open a directory for fsync (EPERM / EISDIR): nothing more to do there.
function fsyncDir(dir) {
  let fd;
  try {
    fd = fs.openSync(dir, 'r');
    fs.fsyncSync(fd);
  } catch (err) {
    if (!['EPERM', 'EISDIR', 'EBADF', 'EINVAL', 'EACCES'].includes(err.code)) throw err;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

// snapshotPath: a consistent copy of the club DB (never the live file). user: an account as auth.js builds it
// ({ id, username, full_name, is_admin, perms, groups }). now: the extract's moment (club time = this PC's).
async function buildExtract({ snapshotPath, user, clubName, now, outPath }) {
  if (!fs.existsSync(snapshotPath)) throw new Error('NO_SNAPSHOT');
  // A limited user without their group list would get the whole club: fail closed.
  if (!user.is_admin && user.groups === undefined) throw new Error('USER_GROUPS_REQUIRED');
  const account = { is_admin: !!user.is_admin, perms: user.is_admin ? [] : [...(user.perms || [])], groups: user.is_admin ? null : user.groups ?? null };
  const me = user.full_name || user.username; // the app's ctx.user: what paid_by and «mine» compare with
  const madeAt = wallClock(now);
  const tmp = `${outPath}.tmp`;
  removeStale(outPath);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  let db = new DatabaseSync(tmp);
  try {
    db.exec(`ATTACH '${readOnlyUri(snapshotPath).replace(/'/g, "''")}' AS src`);
    const scope = Array.isArray(account.groups) ? new Set(account.groups.map(Number)) : null;
    db.function('in_scope', (g) => (scope === null || (g != null && scope.has(Number(g))) ? 1 : 0));
    db.function('scope_all', () => (scope === null ? 1 : 0));
    db.function('ulower', (s) => (s == null ? null : String(s).toLowerCase()));
    const schemaVersion = db.prepare('PRAGMA src.user_version').get().user_version;
    const currency = db.prepare("SELECT value FROM src.settings WHERE key = 'currency'").get()?.value || 'AMD'; // the web page shows amounts in it

    db.exec('BEGIN');
    for (const [table, cols] of Object.entries(EXTRACT_TABLES)) copyTable(db, table, cols);
    copySettings(db);
    keepScope(db, account);
    dropOrphans(db);
    const adapter = adapterOf(db);
    const settings = () => Object.fromEntries(adapter.all('SELECT key, value FROM settings').map((r) => [r.key, r.value]));
    const env = { clock: () => new Date(now.getTime()), settings, may: (perm) => has(account, perm), user: me };
    keepActivity(db, createReportQueries(adapter), env, account);
    dropUnread(db, account);
    hideActivityMeta(db, account);
    hidePersonal(db, account);
    hideOtherCashiers(db, account, me);
    dropOrphans(db);
    writeMeta(adapter, {
      club_name: String(clubName || ''), made_at: madeAt, time_zone: 'Asia/Yerevan', report_api: String(REPORT_API),
      schema_version: String(schemaVersion), currency: String(currency), user_id: user.id != null ? String(user.id) : null, username: user.username,
      full_name: user.full_name ?? null, is_admin: account.is_admin ? '1' : '0', perms: account.perms, groups: account.groups,
    });
    db.exec('COMMIT');
    db.exec('DETACH src');
    db.exec('VACUUM'); // no freed pages keep a removed value
    db.close();
    db = null;
    fsyncFile(tmp);
    renameRetry(tmp, outPath);
    fsyncDir(path.dirname(outPath));
    return { path: outPath, bytes: fs.statSync(outPath).size, madeAt };
  } catch (err) {
    // Any failure, even after COMMIT: no open handle and no half-made file; outPath (the last good one) is untouched.
    try {
      db?.close();
    } catch {
      // already closed
    }
    removeStale(outPath);
    throw err;
  }
}

module.exports = { buildExtract, EXTRACT_TABLES, EXTRACT_SETTINGS, PLACEHOLDER };
