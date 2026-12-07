// BL-29: the per-user reports extract (electron/webExtract.js) gives, for its user, exactly the app's results
// for the 8 report calls (electron/extractRpc.mjs on the file vs service.call with the user's session).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { makeService, ok } = require('./helpers');
const { openAdapter } = require('./helpers/extractAdapter');
const { richSeed, NOW, MADE_AT, CASHIER_A } = require('./helpers/richSeed');
const { buildExtract } = require('../electron/webExtract');

const ROLES = [
  { key: 'accountant', username: 'acc', full_name: 'Accountant', perms: ['reports.view', 'reports.dashboard', 'payments.view'] },
  { key: 'noPayments', username: 'nopay', full_name: 'No Pay', perms: ['reports.view', 'reports.dashboard', 'students.view', 'students.personal', 'individual.view'] },
  { key: 'noPersonal', username: 'nopers', full_name: 'No Personal', perms: ['reports.view', 'reports.dashboard', 'reports.salesAll', 'payments.view', 'students.view', 'individual.view'] },
  // Cashier A: sales of their own today, others' not (no «reports.salesAll», no «reports.view»).
  { key: 'salesNoAll', username: 'kassa1', full_name: CASHIER_A, perms: ['reports.dashboard', 'reports.sales', 'payments.view', 'payments.take', 'students.view'] },
  { key: 'limited', username: 'coach', full_name: 'Coach One', perms: ['reports.view', 'reports.dashboard', 'payments.view', 'students.view', 'students.personal', 'individual.view'], groups: [1, 2] },
];

const range = { from: '2025-12', to: '2026-11' };
const sheets = [
  { kind: 'debts' }, { kind: 'debts', groupId: 1 },
  { kind: 'feesByGroup', period: '2026-10' }, { kind: 'feesByGroup', period: '2026-01' }, { kind: 'feesByGroup' },
  { kind: 'discounts', from: '2026-01-01', to: '2026-11-30' },
  { kind: 'attendance', period: '2026-10' }, { kind: 'attendance', period: '2026-11', groupId: 2 },
  { kind: 'joinsLeaves', from: '2025-01-01', to: '2026-11-30' },
  { kind: 'salesAnalysis', from: '2026-06-01', to: '2026-11-30' },
  { kind: 'hdmReceipts', from: '2026-06-01', to: '2026-11-30' },
  { kind: 'groupsSummary', period: '2026-11' }, { kind: 'groupsSummary', period: '2026-10', groupId: 3 },
  { kind: 'missingDocs' },
];
const PARAMS = [
  ['dashboard.summary', {}],
  ...[true, false].flatMap((mine) => [{ mine }, { mine, date: 'week' }, { mine, date: '2026-11-19' }]).map((p) => ['dashboard.today.list', p]),
  ...[undefined, 'card', 'easypay', 'transfer'].map((method) => ['reports.list', { method, from: '2025-01-01', to: '2026-12-31' }]),
  ['reports.list', { from: '2026-11-01', to: '2026-11-30' }],
  ...sheets.map((p) => ['reports.sheet', p]),
  ['stats.sheet', range],
  ['individual.sheet', range],
  ['students.list', {}], ['students.list', { status: 'active' }], ['students.list', { status: 'inactive' }],
  ['students.list', { groupId: 1 }], ['students.list', { status: 'active', monthsFrom: '2025-12', monthsTo: '2026-11' }],
  ['students.list', { groupId: 2, monthsFrom: '2026-06', monthsTo: '2026-11' }],
  // No `search`: a search on a field the user can't see finds nothing on the web (accepted, owner 2026-12-07).
  ['groups.list', {}], ['groups.list', { month: '2026-10' }],
];

// One seeded club, a snapshot of it (as the copies cycle makes), and an extract per role.
let setup;
async function club() {
  if (setup) return setup;
  const { service, db, dir } = makeService({}, () => new Date(NOW));
  const { tokens } = richSeed(service, db, { users: ROLES });
  const snapshotPath = path.join(dir, 'snapshot.db');
  db.exec(`VACUUM INTO '${snapshotPath.replace(/'/g, "''")}'`);
  const accounts = ok(service.call('users.list', {}, { token: tokens.admin }));
  const { createExtractRpc } = await import('../electron/extractRpc.mjs');
  const roles = {};
  for (const key of ['admin', ...ROLES.map((r) => r.key)]) {
    const username = key === 'admin' ? 'admin' : ROLES.find((r) => r.key === key).username;
    const user = accounts.find((u) => u.username === username);
    const outPath = path.join(dir, 'extracts', `${key}.db`);
    const built = await buildExtract({ snapshotPath, user, clubName: 'Test FC', now: new Date(NOW), outPath });
    const adapter = await openAdapter(outPath, { readOnly: true });
    roles[key] = { token: tokens[key], user, built, adapter, rpc: createExtractRpc(adapter) };
  }
  setup = { service, db, dir, roles, snapshotPath };
  return setup;
}

// Both sides as { ok, data } / { ok: false }: refusals match when both refuse (error codes differ by design).
const same = (r) => (r.ok ? { ok: true, data: r.data !== undefined ? r.data : r.result } : { ok: false });

test('extract gives the app\'s results for every role', async () => {
  const { service, roles } = await club();
  let compared = 0;
  let refused = 0;
  for (const [key, role] of Object.entries(roles)) {
    assert.equal(role.built.madeAt, MADE_AT);
    for (const [method, params] of PARAMS) {
      const app = service.call(method, params, { token: role.token });
      const web = role.rpc.call(method, params);
      assert.deepStrictEqual(same(web), same(app), `${key} ${method} ${JSON.stringify(params)}`);
      compared++;
      if (!app.ok) refused++;
    }
  }
  assert.equal(compared, 6 * PARAMS.length);
  assert.ok(refused > 0 && refused < compared / 2, `refused ${refused}`);
});

test('the matrix is not vacuous: the roles really see different things', async () => {
  const { roles } = await club();
  const rows = (key, m, p) => roles[key].rpc.call(m, p).data;
  // Hidden personal values: placeholder in the file, null in the results.
  const missing = rows('noPersonal', 'reports.sheet', { kind: 'missingDocs' });
  assert.ok(missing.length > 0 && missing.every((r) => r.parent_phone === null));
  assert.deepEqual(missing.map((r) => r.student), rows('admin', 'reports.sheet', { kind: 'missingDocs' }).map((r) => r.student));
  // Cashier A's own sales today, but not B's; the admin sees both.
  const mine = rows('salesNoAll', 'dashboard.today.list', { mine: true }).rows;
  assert.ok(mine.length > 0 && mine.every((r) => r.paid_by === CASHIER_A));
  assert.ok(rows('admin', 'dashboard.today.list', { mine: false }).rows.length > mine.length);
  assert.equal(roles.salesNoAll.rpc.call('dashboard.today.list', { mine: false }).ok, false);
  // The dashboard's activity: 12 rows, the switched-off feature's actions left out.
  const activity = rows('admin', 'dashboard.summary', {}).activity;
  assert.equal(activity.length, 12);
  assert.ok(activity.every((a) => !a.action.startsWith('schedule.')));
  // Whole-club reports are refused to the limited user, as in the app.
  assert.deepEqual(roles.limited.rpc.call('stats.sheet', range), { ok: false, error: 'OUT_OF_SCOPE' });
});

test('limited user never sees group-less student', async () => {
  const { service, roles } = await club();
  const { adapter, token, rpc } = roles.limited;
  assert.equal(adapter.one('SELECT COUNT(*) AS n FROM students WHERE group_id IS NULL OR group_id NOT IN (1, 2)').n, 0);
  assert.equal(adapter.one('SELECT COUNT(*) AS n FROM charges WHERE student_id IN (10, 11, 12)').n, 0);
  assert.equal(adapter.one('SELECT COUNT(*) AS n FROM groups WHERE id NOT IN (1, 2)').n, 0);
  const ids = (r) => r.map((s) => s.id);
  assert.ok(!ids(ok(service.call('students.list', {}, { token }))).includes(10));
  assert.ok(!ids(rpc.call('students.list', {}).data).includes(10));
  assert.ok(ids(roles.admin.rpc.call('students.list', {}).data).includes(10)); // the admin's extract has them
});

test('the extract holds only what its user\'s calls read', async () => {
  const { roles } = await club();
  const { EXTRACT_TABLES } = require('../electron/webExtract');
  for (const [key, { adapter }] of Object.entries(roles)) {
    const tables = adapter.all(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`).map((r) => r.name).sort();
    assert.deepEqual(tables, [...Object.keys(EXTRACT_TABLES), 'meta', 'settings'].sort(), key);
    for (const t of Object.keys(EXTRACT_TABLES))
      for (const c of adapter.all(`PRAGMA table_info(${t})`)) assert.ok(EXTRACT_TABLES[t].includes(c.name), `${key} ${t}.${c.name}`);
    const keys = adapter.all('SELECT key FROM settings').map((r) => r.key).sort();
    assert.deepEqual(keys, ['feature_schedule', 'holidays'], key);
    // No planner statistics: they would carry the whole club's row counts.
    assert.equal(adapter.one(`SELECT COUNT(*) AS n FROM sqlite_master WHERE name LIKE 'sqlite_stat%'`).n, 0, key);
  }
  // Activity: the dashboard's 12 rows (+ the moments of this week's visible sales, trimmed).
  assert.ok(roles.admin.adapter.one('SELECT COUNT(*) AS n FROM activity_log').n < 20);
  // Without «reports.view» / «reports.salesAll»: other cashiers' names are gone.
  const names = roles.salesNoAll.adapter.all('SELECT DISTINCT paid_by FROM charges WHERE paid_by IS NOT NULL').map((r) => r.paid_by);
  assert.deepEqual(names, [CASHIER_A]);
  // Without «reports.sales»: the receipt lines salesAnalysis alone reads.
  assert.equal(roles.accountant.adapter.one('SELECT COUNT(*) AS n FROM charges WHERE hdm_code IS NOT NULL').n, 0);
  assert.ok(roles.admin.adapter.one('SELECT COUNT(*) AS n FROM charges WHERE hdm_code IS NOT NULL').n > 0);
});

test('power-safe: built in a temporary file, stale ones removed, nothing left over', async () => {
  const { roles, snapshotPath, dir } = await club();
  const outPath = path.join(dir, 'again', 'x.db');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(`${outPath}.tmp`, 'half-written by a power cut');
  fs.writeFileSync(`${outPath}.tmp-journal`, 'junk');
  const r = await buildExtract({ snapshotPath, user: roles.admin.user, clubName: 'Test FC', now: new Date(NOW), outPath });
  assert.equal(r.path, outPath);
  assert.equal(r.bytes, fs.statSync(outPath).size);
  assert.deepEqual(fs.readdirSync(path.dirname(outPath)), ['x.db']);
  const a = await openAdapter(outPath, { readOnly: true });
  assert.equal(a.one(`SELECT value FROM meta WHERE key = 'club_name'`).value, 'Test FC');
  a.db.close();
});
