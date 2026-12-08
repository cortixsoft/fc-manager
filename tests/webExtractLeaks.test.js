// BL-29: the per-user reports extract leaves the club, so nothing hidden may be in it: not in any cell of any table
// and not in the raw file bytes (freelist pages). Rules: owner 2026-12-07 «Same as the app» (task-5-report.md, A5).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { buildClub, GROUPS_ONLY } = require('./helpers/extractClub');
const { MARKERS } = require('./helpers/richSeed');
const { EXTRACT_TABLES, PLACEHOLDER } = require('../electron/webExtract');

let setup;
const club = async () => (setup ||= await buildClub([GROUPS_ONLY]));

// Every cell of every table as text, with where it came from.
function cells(adapter) {
  const out = [];
  const tables = adapter.all(`SELECT name FROM sqlite_master WHERE type = 'table'`).map((r) => r.name);
  for (const t of tables)
    for (const row of adapter.all(`SELECT * FROM "${t}"`))
      for (const [col, v] of Object.entries(row)) if (v !== null) out.push({ t, col, text: Buffer.isBuffer(v) ? v.toString('latin1') : String(v) });
  return out;
}
const holds = (list, marker) => list.some((c) => c.text.includes(marker));
const rawHolds = (file, marker) => fs.readFileSync(file).includes(Buffer.from(marker, 'utf8'));

const WITH_PERSONAL = ['admin', 'noPayments', 'limited'];
const WITHOUT_PERSONAL = ['accountant', 'noPersonal', 'salesNoAll', 'groupsOnly'];

test('nothing outside the whitelist', async () => {
  const { roles } = await club();
  const allowed = new Set([...Object.keys(EXTRACT_TABLES), 'meta', 'settings']);
  for (const [key, { adapter }] of Object.entries(roles)) {
    const tables = adapter.all(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`).map((r) => r.name);
    for (const t of tables) {
      assert.ok(allowed.has(t), `${key}: table ${t}`);
      if (EXTRACT_TABLES[t])
        for (const c of adapter.all(`PRAGMA table_info("${t}")`)) assert.ok(EXTRACT_TABLES[t].includes(c.name), `${key} ${t}.${c.name}`);
    }
    // Views, triggers and other objects carry SQL too.
    const others = adapter.all(`SELECT type, name FROM sqlite_master WHERE type NOT IN ('table', 'index')`);
    assert.deepEqual(others, [], key);
  }
});

test('always secret: absent for every role, admin too (cells and bytes)', async () => {
  const { roles, service } = await club();
  // The seed's «old activity» row is below the dashboard's 12, unless scope filtering moves it up (the limited user):
  // then the app itself returns it, so the file may hold it exactly there.
  const shownByApp = (token) => JSON.stringify(service.call('dashboard.summary', {}, { token })).includes(MARKERS.alwaysSecret.oldActivity);
  assert.ok(!shownByApp(roles.admin.token));
  for (const [key, { adapter, built, token }] of Object.entries(roles)) {
    const list = cells(adapter);
    for (const [name, marker] of Object.entries(MARKERS.alwaysSecret)) {
      if (name === 'oldActivity' && shownByApp(token)) continue;
      assert.ok(!holds(list, marker), `${key}: cell with ${name}`);
      assert.ok(!rawHolds(built.path, marker), `${key}: bytes with ${name}`);
    }
  }
});

test('personal fields: placeholder without students.personal, real values with it', async () => {
  const { roles } = await club();
  assert.ok(MARKERS.personal.length > 100);
  for (const key of WITHOUT_PERSONAL) {
    const { adapter, built } = roles[key];
    const list = cells(adapter);
    for (const marker of MARKERS.personal) {
      assert.ok(!holds(list, marker), `${key}: cell with ${marker}`);
      assert.ok(!rawHolds(built.path, marker), `${key}: bytes with ${marker}`);
    }
  }
  // Not vacuous: where the app shows them they are there (the limited user: their groups' students only).
  for (const key of WITH_PERSONAL) {
    const list = cells(roles[key].adapter);
    for (const f of ['phone', 'document_no', 'parent_doc_no', 'parent_address']) assert.ok(holds(list, `ZZPERS_${f}_1`), `${key}: ${f} of student 1`);
  }
  // The hidden ones are stored as the placeholder (read by the missing-documents report), where the student has a value.
  const { adapter } = roles.noPersonal;
  assert.equal(adapter.one('SELECT parent_phone AS v FROM students WHERE id = 1').v, PLACEHOLDER);
  assert.equal(adapter.one('SELECT document_no AS v FROM students WHERE id = 3').v, null); // student 3 has none
  assert.equal(adapter.one(`SELECT COUNT(*) AS n FROM students WHERE phone IS NOT NULL AND phone <> '${PLACEHOLDER}'`).n, 0);
});

test('notes and activity follow the app', async () => {
  const { roles } = await club();
  // student.updated meta holds old / new field values (phone...): only with students.personal (the app blanks it).
  for (const key of ['admin', 'noPayments', 'limited'])
    assert.ok(holds(cells(roles[key].adapter), MARKERS.appShowsInActivity), `${key} keeps activity meta`);
  for (const key of ['accountant', 'noPersonal', 'salesNoAll', 'dashOnly']) {
    assert.ok(!holds(cells(roles[key].adapter), MARKERS.appShowsInActivity), `${key}: cell`);
    assert.ok(!rawHolds(roles[key].built.path, MARKERS.appShowsInActivity), `${key}: bytes`);
  }
  assert.ok(holds(cells(roles.admin.adapter), MARKERS.noteText));
});

test('another cashier\'s sales: name hidden only where the app hides it', async () => {
  const { roles } = await club();
  const b = MARKERS.otherUserSale;
  // Without reports.salesAll and reports.view: not in any cell, nor in the bytes.
  for (const key of ['salesNoAll', 'groupsOnly']) {
    assert.ok(!holds(cells(roles[key].adapter), b), `${key}: cell`);
    assert.ok(!rawHolds(roles[key].built.path, b), `${key}: bytes`);
  }
  // Where the app shows paid_by (reports.view / reports.salesAll) it is kept.
  for (const key of ['admin', 'accountant', 'noPersonal'])
    assert.ok(roles[key].adapter.one(`SELECT COUNT(*) AS n FROM charges WHERE paid_by = '${b}'`).n > 0, key);
  // The rows themselves stay for a user who sees today's sales: amounts and ids, name NULL.
  const { adapter } = roles.salesNoAll;
  assert.ok(adapter.one('SELECT COUNT(*) AS n FROM charges WHERE paid_by IS NULL AND status = \'paid\'').n > 0);
});

test('the limited user\'s file holds no row of other groups', async () => {
  const { roles, db } = await club();
  const { adapter, built } = roles.limited;
  const list = cells(adapter);
  // Students 7, 8 (group 3), 9 (group 4), 10–12 (no group): personal markers, names, group names, a note.
  for (const sid of [7, 8, 9, 10, 11, 12])
    for (const f of ['phone', 'parent_email']) {
      assert.ok(!holds(list, `ZZPERS_${f}_${sid}`), `student ${sid}`);
      assert.ok(!rawHolds(built.path, `ZZPERS_${f}_${sid}`), `student ${sid} bytes`);
    }
  for (const text of ['Չեմպ', 'Հին', 'Coach Old', 'Note about 7', 'Էլոյան', 'Իսրայելյան', 'Լալայան'])
    assert.ok(!holds(list, text), text);
  for (const row of adapter.all('SELECT id FROM groups')) assert.ok([1, 2].includes(row.id), `groups ${row.id}`);
  for (const row of adapter.all('SELECT id, group_id FROM students')) assert.ok([1, 2].includes(row.group_id), `students ${row.id}`);
  for (const row of adapter.all('SELECT id, group_id FROM training_days')) assert.ok([1, 2].includes(row.group_id), `training_days ${row.id}`);
  // The in-scope students are exactly the source's students of groups 1 and 2; every child row belongs to one of them.
  const ids = (rows) => rows.map((r) => r.id);
  assert.deepEqual(ids(adapter.all('SELECT id FROM students ORDER BY id')), ids(db.prepare('SELECT id FROM students WHERE group_id IN (1, 2) ORDER BY id').all()));
  for (const t of ['charges', 'attendance', 'individual_lessons', 'contracts', 'student_notes']) {
    // Not vacuous: the source has rows of out-of-scope students here (and the extract's table is not just empty).
    const out = 'student_id NOT IN (SELECT id FROM students WHERE group_id IN (1, 2))';
    assert.ok(db.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE ${out}`).get().n > 0, `source ${t} has other groups' rows`);
    assert.equal(adapter.one(`SELECT COUNT(*) AS n FROM ${t} WHERE student_id NOT IN (SELECT id FROM students)`).n, 0, `${t} orphan rows`);
    if (t !== 'individual_lessons' && t !== 'contracts') assert.ok(adapter.one(`SELECT COUNT(*) AS n FROM ${t}`).n > 0, `${t} kept rows`);
  }
  // The admin's file has them (not vacuous).
  assert.ok(holds(cells(roles.admin.adapter), 'Չեմպ'));
});

test('a user with only groups.list gets nothing but what it reads', async () => {
  const { roles } = await club();
  const { adapter, rpc, built } = roles.groupsOnly;
  assert.equal(rpc.call('groups.list', {}).ok, true);
  assert.equal(rpc.call('dashboard.summary', {}).ok, false);
  assert.equal(adapter.one('SELECT COUNT(*) AS n FROM attendance WHERE status IS NOT NULL').n, 0, 'attendance.status');
  assert.equal(adapter.one('SELECT COUNT(*) AS n FROM activity_log').n, 0);
  // groups.list reads groups, the active students' id, group_id, status (the head count) and the training / marked days; no status.
  const base = ['id', 'group_id', 'status'];
  for (const c of cells(adapter)) {
    const fine = ['groups', 'settings', 'meta', 'training_days'].includes(c.t) || (c.t === 'students' && base.includes(c.col)) ||
      (c.t === 'attendance' && c.col !== 'status'); // the day counts of groups.list
    assert.ok(fine, `${c.t}.${c.col} = ${c.text}`);
  }
  assert.ok(!rawHolds(built.path, 'ZZSALEB'));
});

test('dashboard-only users get only the students columns the dashboard reads', async () => {
  const { roles } = await club();
  const dash = ['id', 'group_id', 'status', 'first_name', 'last_name', 'individual', 'join_date', 'leave_date', 'unilateral'];
  for (const key of ['dashOnly']) {
    assert.equal(roles[key].rpc.call('dashboard.summary', {}).ok, true, key);
    for (const c of cells(roles[key].adapter).filter((x) => x.t === 'students')) assert.ok(dash.includes(c.col), `${key} students.${c.col} = ${c.text}`);
    assert.ok(roles[key].adapter.one('SELECT COUNT(*) AS n FROM students WHERE first_name IS NOT NULL').n > 0, `${key} not vacuous`);
  }
  // A student-menu user still has the wider set.
  assert.ok(roles.noPayments.adapter.one('SELECT COUNT(*) AS n FROM students WHERE birth_date IS NOT NULL').n > 0);
});

test('no leftovers after VACUUM: the raw file has no marker', async () => {
  const { roles } = await club();
  // (oldActivity: see above; the limited user's dashboard shows it)
  const secret = Object.entries(MARKERS.alwaysSecret).filter(([n]) => n !== 'oldActivity').map(([, m]) => m);
  for (const [key, { built }] of Object.entries(roles)) {
    const bytes = fs.readFileSync(built.path);
    for (const m of secret) assert.ok(!bytes.includes(Buffer.from(m)), `${key}: ${m}`);
    assert.ok(bytes.subarray(0, 15).toString() === 'SQLite format 3');
  }
});
