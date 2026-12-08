const test = require('node:test');
const assert = require('node:assert/strict');
const { makeService, columns, ok } = require('./helpers');
const { newFeeFor } = require('../electron/priceChange');

test('newFeeFor: full price moves to the new price', () => {
  assert.deepEqual(newFeeFor(30000, null, 30000, 25000), { fee: 25000, rule: 'price' });
});

test('newFeeFor: whole 5 % shares scale proportionally', () => {
  assert.deepEqual(newFeeFor(15000, 'half', 30000, 25000), { fee: 12500, rule: 'share' });
  assert.deepEqual(newFeeFor(22500, null, 30000, 25000), { fee: 18750, rule: 'share' });
});

test('newFeeFor: free stays free', () => {
  assert.deepEqual(newFeeFor(0, null, 30000, 25000), { fee: 0, rule: 'free' });
});

test('newFeeFor: other amounts are special and kept', () => {
  assert.deepEqual(newFeeFor(20000, null, 30000, 25000), { fee: 20000, rule: 'special' });
  assert.deepEqual(newFeeFor(15000, 'order', 30000, 25000), { fee: 15000, rule: 'special' });
});

test('newFeeFor: order category is special even at the old price', () => {
  assert.deepEqual(newFeeFor(30000, 'order', 30000, 25000), { fee: 30000, rule: 'special' });
});

test('newFeeFor: above the new price wins over share', () => {
  assert.deepEqual(newFeeFor(27000, null, 30000, 25000), { fee: 27000, rule: 'above' });
});

test('migration v49 creates price_changes', () => {
  const { db } = makeService();
  const cols = columns(db, 'price_changes');
  for (const c of ['kind', 'from_period', 'old_price', 'new_price', 'status', 'summary']) assert.ok(cols.includes(c), c);
});

// ---------------------------------------------------------------- service (BL-17 Task 2)
// A training group at 30 000 with four students; the club is closed 16 Dec – 15 Jan (December and January half).
function setup(start = new Date(2026, 11, 10, 12, 0)) {
  let now = start;
  const { service, db } = makeService(undefined, () => now);
  ok(service.call('settings.update', { billing_start: '2026-12', holidays: JSON.stringify([{ from: '2026-12-16', to: '2027-01-15' }]) }));
  const group = ok(service.call('groups.save', { name: 'T', monthly_fee: 30000, championship: 0 })).id;
  const mk = (name, fee, join = '2026-01-01', category = null) =>
    ok(service.call('students.save', { first_name: name, last_name: 'X', group_id: group, monthly_fee: fee, category, status: 'active', join_date: join })).id;
  const ids = { full: mk('Full', 30000), half: mk('Half', 15000), special: mk('Spec', 20000), free: mk('Free', 0) };
  const feeOf = (id) => db.prepare('SELECT monthly_fee FROM students WHERE id = ?').get(id).monthly_fee;
  const charge = (id, period) => db.prepare(`SELECT amount, status FROM charges WHERE student_id = ? AND kind = 'monthly' AND period = ?`).get(id, period);
  const schedule = (from = '2027-01') => ok(service.call('prices.schedule', { kind: 'training', oldPrice: 30000, newPrice: 25000, from })).id;
  return { service, db, group, ids, feeOf, charge, schedule, setNow: (d) => { now = d; } };
}
const at = (y, m, d) => new Date(y, m - 1, d, 12, 0);

test('prices.preview lists each student with the new fee and rule', () => {
  const { service, ids, group } = setup();
  const r = ok(service.call('prices.preview', { kind: 'training', oldPrice: 30000, newPrice: 25000, from: '2027-01' }));
  assert.deepEqual(r.groups.map((g) => g.id), [group]);
  const by = Object.fromEntries(r.students.map((s) => [s.id, s]));
  assert.deepEqual([by[ids.full].newFee, by[ids.full].rule], [25000, 'price']);
  assert.deepEqual([by[ids.half].newFee, by[ids.half].rule], [12500, 'share']);
  assert.deepEqual([by[ids.special].newFee, by[ids.special].rule], [20000, 'special']);
  assert.deepEqual([by[ids.free].newFee, by[ids.free].rule], [0, 'free']);
});

test('prices.preview: other groups at another price and fixed-fee automations are listed', () => {
  const { service } = setup();
  const other = ok(service.call('groups.save', { name: 'O', monthly_fee: 28000, championship: 0 })).id;
  const r = ok(service.call('prices.preview', { kind: 'training', oldPrice: 30000, newPrice: 25000, from: '2027-01' }));
  assert.deepEqual(r.otherGroups.map((g) => g.id), [other]);
  assert.deepEqual(r.automations, []);
});

test('scheduled change does nothing before its month; December stays', () => {
  const { service, ids, feeOf, charge, schedule, setNow } = setup();
  schedule();
  setNow(at(2026, 12, 20));
  assert.deepEqual(service.priceChanges.due(), []);
  assert.deepEqual(service.priceChanges.applyDue(), []);
  assert.equal(feeOf(ids.full), 30000);
  assert.equal(charge(ids.full, '2026-12').amount, 15000);
});

test('applyDue in January: new fees, half-month charges, setting and group fee', () => {
  const { service, db, ids, group, feeOf, charge, schedule, setNow } = setup();
  schedule();
  setNow(at(2027, 1, 1));
  service.ensureMonthlyCharges();
  assert.equal(charge(ids.full, '2027-01').amount, 15000);
  const out = service.priceChanges.applyDue();
  assert.equal(out.length, 1);
  assert.equal(out[0].changedStudents, 2);
  assert.equal(charge(ids.full, '2027-01').amount, 12500);
  assert.equal(charge(ids.half, '2027-01').amount, 6250);
  assert.equal(charge(ids.special, '2027-01').amount, 10000);
  assert.equal(charge(ids.full, '2026-12').amount, 15000);
  assert.equal(feeOf(ids.full), 25000);
  assert.equal(feeOf(ids.half), 12500);
  assert.equal(feeOf(ids.special), 20000);
  assert.equal(db.prepare('SELECT monthly_fee FROM groups WHERE id = ?').get(group).monthly_fee, 25000);
  assert.equal(service.settings().price_training, '25000');
  const row = db.prepare('SELECT status, summary FROM price_changes').get();
  assert.equal(row.status, 'applied');
  assert.equal(JSON.parse(row.summary).price, 1);
  const hist = ok(service.call('students.history', { id: ids.full }));
  assert.ok(JSON.stringify(hist).includes('student.feeRepriced'));
});

test('February is billed at the new price', () => {
  const { service, ids, charge, schedule, setNow } = setup();
  schedule();
  setNow(at(2027, 1, 1));
  service.ensureMonthlyCharges();
  service.priceChanges.applyDue();
  setNow(at(2027, 2, 1));
  service.ensureMonthlyCharges();
  assert.equal(charge(ids.full, '2027-02').amount, 25000);
  assert.equal(charge(ids.half, '2027-02').amount, 12500);
});

test('a charge already paid is unchanged and shown in the preview', () => {
  const { service, db, ids, charge, schedule, setNow } = setup();
  schedule();
  setNow(at(2027, 1, 1));
  service.ensureMonthlyCharges();
  const c = db.prepare(`SELECT id FROM charges WHERE student_id = ? AND period = '2027-01'`).get(ids.half);
  ok(service.call('charges.markPaid', { ids: [c.id], method: 'cash' }));
  const r = ok(service.call('prices.preview', { kind: 'training', oldPrice: 30000, newPrice: 25000, from: '2027-01' }));
  assert.deepEqual(r.paid.map((p) => [p.studentId, p.period, p.amount]), [[ids.half, '2027-01', 7500]]);
  service.priceChanges.applyDue();
  assert.equal(charge(ids.half, '2027-01').amount, 7500);
});

test('applyDue twice changes once', () => {
  const { service, db, schedule, setNow } = setup();
  schedule();
  setNow(at(2027, 1, 1));
  assert.equal(service.priceChanges.applyDue().length, 1);
  assert.deepEqual(service.priceChanges.applyDue(), []);
  assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM activity_log WHERE action = 'price.changed'`).get().n, 1);
});

test('a cancelled change is never applied', () => {
  const { service, ids, feeOf, schedule, setNow } = setup();
  const id = schedule();
  assert.equal(ok(service.call('prices.pending', {})).length, 1);
  ok(service.call('prices.cancel', { id }));
  assert.deepEqual(ok(service.call('prices.pending', {})), []);
  setNow(at(2027, 1, 1));
  assert.deepEqual(service.priceChanges.applyDue(), []);
  assert.equal(feeOf(ids.full), 30000);
});

test('scheduling again replaces the earlier scheduled change of that kind', () => {
  const { service, db, schedule } = setup();
  const a = schedule('2027-01');
  const b = schedule('2027-02');
  assert.notEqual(a, b);
  assert.equal(db.prepare('SELECT status FROM price_changes WHERE id = ?').get(a).status, 'cancelled');
  assert.deepEqual(ok(service.call('prices.pending', {})).map((r) => r.id), [b]);
});

test('a failure in the middle of an apply rolls everything back', () => {
  const { service, db, ids, feeOf, charge, schedule, setNow } = setup();
  schedule();
  setNow(at(2027, 1, 1));
  service.ensureMonthlyCharges();
  let n = 0;
  assert.throws(() => service.priceChanges.applyDue({ user: 'system' }, { onStudent: () => { if (++n === 2) throw new Error('boom'); } }), /boom/);
  assert.equal(feeOf(ids.full), 30000);
  assert.equal(feeOf(ids.half), 15000);
  assert.equal(charge(ids.full, '2027-01').amount, 15000);
  assert.equal(db.prepare('SELECT status FROM price_changes').get().status, 'scheduled');
  assert.notEqual(service.settings().price_training, '25000');
  // the next try (e.g. after the restart) works
  assert.equal(service.priceChanges.applyDue().length, 1);
});

test('a fee edited by hand to another amount is kept', () => {
  const { service, ids, feeOf, schedule, setNow } = setup();
  schedule();
  ok(service.call('students.save', { id: ids.full, first_name: 'Full', last_name: 'X', group_id: 1, monthly_fee: 20000, status: 'active', join_date: '2026-01-01' }));
  setNow(at(2027, 1, 1));
  service.priceChanges.applyDue();
  assert.equal(feeOf(ids.full), 20000);
});

test('a late joiner pays the half of the new price in the joining month', () => {
  const { service, ids, charge, schedule, setNow, group } = setup(at(2027, 2, 10));
  void group;
  const late = ok(service.call('students.save', { first_name: 'Late', last_name: 'X', group_id: 1, monthly_fee: 30000, status: 'active', join_date: '2027-03-20' })).id;
  schedule('2027-03');
  setNow(at(2027, 3, 21));
  service.ensureMonthlyCharges();
  assert.equal(charge(late, '2027-03').amount, 15000);
  service.priceChanges.applyDue();
  assert.equal(charge(late, '2027-03').amount, 12500);
  void ids;
});

test('prices.schedule refuses a past month and bad prices', () => {
  const { service } = setup();
  const bad = (p) => service.call('prices.schedule', { kind: 'training', oldPrice: 30000, newPrice: 25000, from: '2027-01', ...p });
  assert.equal(bad({ from: '2026-11' }).error, 'PRICE_PERIOD_INVALID');
  assert.equal(bad({ from: 'x' }).error, 'PRICE_PERIOD_INVALID');
  assert.equal(bad({ newPrice: 30000 }).error, 'PRICE_INVALID');
  assert.equal(bad({ newPrice: -5 }).error, 'PRICE_INVALID');
  assert.equal(bad({ kind: 'other' }).error, 'PRICE_INVALID');
  assert.equal(bad({}).ok, true);
});

test('prices.schedule needs the fee right as well as the club right', async () => {
  const { service } = setup();
  ok(service.call('users.save', { username: 'admin', password: 'admin1', perms: [] }));
  const admin = ok(service.call('auth.login', { username: 'admin', password: 'admin1' })).token;
  ok(service.call('users.save', { username: 'boss', password: 'boss12', perms: ['settings.club'] }, { token: admin }));
  const boss = ok(service.call('auth.login', { username: 'boss', password: 'boss12' })).token;
  const r = service.call('prices.schedule', { kind: 'training', oldPrice: 30000, newPrice: 25000, from: '2027-01' }, { token: boss });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'FORBIDDEN');
});

test('prices.schedule calls the hook after the save', async () => {
  const { service } = setup();
  let calls = 0;
  service.setPriceChangeHook(() => { calls++; });
  ok(service.call('prices.schedule', { kind: 'training', oldPrice: 30000, newPrice: 25000, from: '2027-01' }));
  assert.equal(calls, 0);
  await new Promise((r) => setImmediate(r));
  assert.equal(calls, 1);
});

test('applyDue gives the write signal once per applied change, none when nothing is due', () => {
  let now = new Date(2026, 11, 10, 12, 0);
  let signals = 0;
  const fs = require('fs'), os = require('os'), path = require('path');
  const { openDatabase } = require('../electron/db');
  const { createService } = require('../electron/service');
  const db = openDatabase(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-test-')), 't.db'));
  const service = createService(db, { getNotify: () => ({}), clock: () => now, onWrite: () => { signals++; } });
  ok(service.call('groups.save', { name: 'T', monthly_fee: 30000, championship: 0 }));
  ok(service.call('prices.schedule', { kind: 'training', oldPrice: 30000, newPrice: 25000, from: '2027-01' }));
  const before = signals;
  service.priceChanges.applyDue();
  assert.equal(signals, before);
  now = new Date(2027, 0, 1, 12, 0);
  service.priceChanges.applyDue();
  assert.equal(signals, before + 1);
  service.priceChanges.applyDue();
  assert.equal(signals, before + 1);
});

test('price error texts exist in both languages', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '../electron/locales.mjs'), 'utf8');
  for (const k of ['error.PRICE_INVALID', 'error.PRICE_PERIOD_INVALID', 'error.PRICE_USE_CHANGE']) assert.equal(src.split(`'${k}'`).length - 1, 2, k);
});

// ---------------------------------------------------------------- final fixes (BL-17)
test('cancelDue cancels due scheduled rows, leaves future ones, and logs', () => {
  const { service, db, schedule, setNow } = setup();
  const due = schedule('2027-01');
  setNow(at(2027, 1, 1));
  const future = ok(service.call('prices.schedule', { kind: 'championship', oldPrice: 35000, newPrice: 30000, from: '2027-05' })).id;
  const out = service.priceChanges.cancelDue({ user: 'system' }, 'restore');
  assert.equal(out, 1);
  const st = (id) => db.prepare('SELECT status FROM price_changes WHERE id = ?').get(id).status;
  assert.equal(st(due), 'cancelled');
  assert.equal(st(future), 'scheduled');
  assert.deepEqual(service.priceChanges.applyDue(), []);
  assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM activity_log WHERE action = 'price.cancelled'`).get().n, 1);
});

test('a group-limited user cannot preview, schedule or cancel a price change', () => {
  const { service, group, schedule } = setup();
  const id = schedule(); // before the first user exists, calls need no sign-in
  ok(service.call('users.save', { username: 'admin', password: 'admin1', perms: [] }));
  const admin = ok(service.call('auth.login', { username: 'admin', password: 'admin1' })).token;
  ok(service.call('users.save', { username: 'coach', password: 'coach1', perms: ['settings.club', 'payments.fee', 'payments.view'], groups: [group] }, { token: admin }));
  const coach = ok(service.call('auth.login', { username: 'coach', password: 'coach1' })).token;
  const a = { kind: 'training', oldPrice: 30000, newPrice: 25000, from: '2027-01' };
  for (const [m, p] of [['prices.preview', a], ['prices.schedule', a], ['prices.cancel', { id }]]) assert.equal(service.call(m, p, { token: coach }).error, 'OUT_OF_SCOPE', m);
  assert.equal(service.call('prices.pending', {}, { token: coach }).ok, true);
});

test('settings.update sets a blank price, refuses to change a set one, accepts the same value', () => {
  const { service } = setup();
  const upd = (v) => service.call('settings.update', { price_training: v });
  ok(upd('30000'));
  assert.equal(upd('26000').error, 'PRICE_USE_CHANGE');
  assert.equal(upd('').error, 'PRICE_USE_CHANGE');
  assert.equal(upd('0').error, 'PRICE_USE_CHANGE');
  ok(upd('30000'));
  assert.equal(service.settings().price_training, '30000');
});

test('settings.update may blank-set a price that is 0', () => {
  const { service } = setup();
  ok(service.call('settings.update', { price_championship: '0' }));
  ok(service.call('settings.update', { price_championship: '35000' }));
  assert.equal(service.settings().price_championship, '35000');
});

test('prices.schedule refuses a stale old price and an absurd price', () => {
  const { service } = setup();
  ok(service.call('settings.update', { price_training: '28000' }));
  const bad = (p) => service.call('prices.schedule', { kind: 'training', oldPrice: 30000, newPrice: 25000, from: '2027-01', ...p });
  assert.equal(bad({}).error, 'PRICE_INVALID'); // the saved price is 28 000
  assert.equal(bad({ oldPrice: 28000 }).ok, true);
  assert.equal(bad({ oldPrice: 28000, newPrice: 10000001 }).error, 'PRICE_INVALID');
  assert.equal(service.call('prices.schedule', { kind: 'championship', oldPrice: 10000001, newPrice: 25000, from: '2027-01' }).error, 'PRICE_INVALID');
});

test('preview: paid lists only paid months; excused unpaid months are listed apart', () => {
  const { service, db, ids, setNow, schedule } = setup();
  schedule();
  setNow(at(2027, 1, 1));
  service.ensureMonthlyCharges();
  const jan = (id) => db.prepare(`SELECT id FROM charges WHERE student_id = ? AND period = '2027-01'`).get(id).id;
  ok(service.call('charges.markPaid', { ids: [jan(ids.full)], method: 'cash' }));
  db.prepare(`UPDATE charges SET status = 'waived' WHERE id = ?`).run(jan(ids.half));
  setNow(at(2027, 2, 1));
  service.ensureMonthlyCharges();
  db.prepare(`UPDATE charges SET excused_by = 1 WHERE student_id = ? AND period = '2027-02'`).run(ids.full);
  const r = ok(service.call('prices.preview', { kind: 'training', oldPrice: 30000, newPrice: 25000, from: '2027-01' }));
  assert.deepEqual(r.paid.map((p) => [p.studentId, p.period, p.status]), [[ids.full, '2027-01', 'paid']]);
  assert.deepEqual(r.excused.map((p) => [p.studentId, p.period]), [[ids.full, '2027-02']]);
});

test('apply keeps excused charges, first-fee month, hand-set amounts and earlier months', () => {
  const { service, db, ids, charge, schedule, setNow, feeOf } = setup();
  schedule();
  setNow(at(2027, 1, 10));
  const late = ok(service.call('students.save', { first_name: 'Late', last_name: 'X', group_id: 1, monthly_fee: 30000, first_fee: 5000, status: 'active', join_date: '2027-01-10' })).id;
  service.ensureMonthlyCharges();
  setNow(at(2027, 2, 1));
  service.ensureMonthlyCharges();
  db.prepare(`UPDATE charges SET excused_by = 1 WHERE student_id = ? AND period = '2027-02'`).run(ids.full); // absence-reduced
  db.prepare(`UPDATE charges SET amount = 27000 WHERE student_id = ? AND period = '2027-02'`).run(ids.half); // by hand
  const dec = charge(ids.full, '2026-12').amount;
  const firstAmount = charge(late, '2027-01').amount;
  assert.equal(firstAmount, 5000);
  service.priceChanges.applyDue();
  assert.equal(charge(ids.full, '2027-02').amount, 30000);
  assert.equal(charge(ids.half, '2027-02').amount, 27000);
  assert.equal(charge(ids.full, '2026-12').amount, dec);
  assert.equal(charge(late, '2027-01').amount, firstAmount);
  assert.equal(feeOf(late), 25000);
  setNow(at(2027, 3, 1));
  service.ensureMonthlyCharges();
  assert.equal(charge(late, '2027-03').amount, 25000);
});

test('delayed apply (PC was off) reprices every unpaid month from the chosen one', () => {
  const { service, ids, charge, schedule, setNow } = setup();
  schedule();
  for (const d of [at(2027, 1, 1), at(2027, 2, 1)]) {
    setNow(d);
    service.ensureMonthlyCharges();
  }
  setNow(at(2027, 3, 5));
  service.ensureMonthlyCharges();
  service.priceChanges.applyDue();
  assert.deepEqual(['2026-12', '2027-01', '2027-02', '2027-03'].map((p) => charge(ids.full, p).amount), [15000, 12500, 25000, 25000]);
});

test('a group fee edited by hand after scheduling is not changed at apply', () => {
  const { service, db, group, ids, feeOf, schedule, setNow } = setup();
  schedule();
  ok(service.call('groups.save', { id: group, name: 'T', monthly_fee: 28000, championship: 0 }));
  const before = feeOf(ids.full);
  setNow(at(2027, 1, 1));
  service.priceChanges.applyDue();
  assert.equal(db.prepare('SELECT monthly_fee FROM groups WHERE id = ?').get(group).monthly_fee, 28000);
  assert.equal(feeOf(ids.full), before);
});

test('price.changed log details are formatted with the amounts and a student count', () => {
  const { service, db, schedule, setNow } = setup();
  schedule();
  setNow(at(2027, 1, 1));
  service.priceChanges.applyDue();
  const d = db.prepare(`SELECT details FROM activity_log WHERE action = 'price.changed'`).get().details;
  assert.match(d, /2027-01/);
  assert.match(d, /30,000/);
  assert.match(d, /25,000/);
  assert.match(d, /2 սան/);
});

test('price.scheduled and price.cancelled log formatted amounts', () => {
  const { service, db, schedule } = setup();
  const id = schedule('2027-01');
  ok(service.call('prices.cancel', { id }));
  for (const a of ['price.scheduled', 'price.cancelled']) {
    const d = db.prepare('SELECT details FROM activity_log WHERE action = ? ORDER BY id DESC').get(a).details;
    assert.doesNotMatch(d, /30000|25000/, a);
  }
});

// Code-read checks for electron/main.js (no harness for it): the restore cancel is a persisted marker.
test('main.js: restore writes a price-cancel marker before the swap and gates applying on it', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '../electron/main.js'), 'utf8');
  assert.doesNotMatch(src, /cancelDueOnStart/);
  assert.ok(src.indexOf('writeJsonSafe(priceCancelMarker()') < src.indexOf('copyReplace(source, dbFile())'));
  assert.match(src, /dropPriceCancelMarker\(\);\s*throw err;/);
  assert.match(src, /if \(!settlePriceCancelMarker\(\)\) return;/);
});
