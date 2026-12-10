// A real ՀԴՄ prints first, then the payment is saved. A power cut (or a lost connection to the main computer) in between
// must not lose the payment: the job is noted on disk before printing (electron/hdmPending.js), the payment and its
// receipt number are saved in one go (service «hdm» parameter), and saving the same receipt again adds nothing.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { makeService, ok, seed } = require('./helpers');
const { createHdmPending } = require('../electron/hdmPending');

const newFile = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-pend-')), 'hdm-pending.json');
const job = { student: 'Արամ Պետրոսյան', method: 'cash', items: [{ label: 'Հունվար', amount: 30000 }], save: { method: 'charges.payMonths', params: { studentId: 1, periods: ['2026-01'] } } };
const RESULT = { test: false, receiptNo: '77', fiscalNo: '123', crn: '555', line: { code: '1', name: 'Ծառայություն', unit: 'ամիս' } };

test('the job is on disk before the ՀԴՄ gets the receipt, and has the receipt number after it', async () => {
  const f = newFile();
  let during;
  const r = await createHdmPending(f).print(job, async () => {
    during = createHdmPending(f).list(); // what a restart after a power cut at this moment would find
    return { ok: true, result: RESULT };
  });
  assert.equal(during.length, 1);
  assert.deepEqual([during[0].job, during[0].result], [job, null]);
  const after = createHdmPending(f).list();
  assert.equal(after[0].id, r.pendingId);
  assert.deepEqual(after[0].result, RESULT);
  createHdmPending(f).done(r.pendingId);
  assert.deepEqual(createHdmPending(f).list(), []);
});

test('refused by the ՀԴՄ: nothing to remember; no answer: remembered, the outcome is unknown', async () => {
  const f = newFile();
  const p = createHdmPending(f);
  const no = await p.print(job, async () => ({ ok: false, error: 'HDM_NO_PAPER', uncertain: false }));
  assert.deepEqual([no.error, p.list()], ['HDM_NO_PAPER', []]);
  const maybe = await p.print(job, async () => ({ ok: false, error: 'HDM_NO_ANSWER', uncertain: true }));
  assert.equal(maybe.uncertain, true);
  assert.deepEqual([p.list().length, p.list()[0].id, p.list()[0].result], [1, maybe.pendingId, null]);
});

test('the note cannot be written: nothing is printed', async () => {
  const f = path.join(newFile(), 'no', 'such', 'folder.json');
  let printed = false;
  const r = await createHdmPending(f).print(job, async () => { printed = true; return { ok: true, result: RESULT }; });
  assert.deepEqual([r.ok, r.error, printed], [false, 'HDM_NOTE_FAILED', false]);
});

test('a receipt being printed right now is not offered as left over', async () => {
  const p = createHdmPending(newFile());
  let during;
  const r = await p.print(job, async () => { during = p.list(); return { ok: true, result: RESULT }; });
  assert.deepEqual(during, []);
  assert.equal(p.list()[0].id, r.pendingId);
});

// ---- the service
const hdm = (extra = {}) => ({ receipt: '77', crn: '555', fiscal: '123', line: RESULT.line, ...extra });
const row = (db, id) => db.prepare('SELECT * FROM charges WHERE id = ?').get(id);
const count = (db) => db.prepare("SELECT COUNT(*) n FROM charges WHERE status = 'paid'").get().n;

test('payMonths with «hdm»: payment and receipt number together; the same receipt again adds nothing', () => {
  const { service, db } = makeService();
  const { studentId } = seed(service);
  const p = { studentId, periods: ['2026-01', '2026-02'], amount: 30000, method: 'cash', paidAt: '2026-02-01', hdm: hdm({ full: { '2026-01': 40000, '2026-02': 30000 } }) };
  const r = ok(service.call('charges.payMonths', p));
  assert.equal(r.receiptSaved, true);
  const c = row(db, r.ids[0]);
  assert.deepEqual([c.status, c.hdm_receipt, c.hdm_crn, c.hdm_fiscal, c.hdm_code, c.hdm_full], ['paid', '77', '555', '123', '1', 40000]);
  const again = ok(service.call('charges.payMonths', { ...p, hdm: { ...p.hdm, again: true } }));
  assert.deepEqual([again.ids, again.periods, again.total, again.receiptSaved], [r.ids, r.periods, r.total, true]);
  assert.equal(count(db), 2);
});

test('markPaid with «hdm»: the same', () => {
  const { service, db } = makeService();
  const { studentId } = seed(service);
  const { id } = ok(service.call('charges.create', { studentId, kind: 'other', amount: 5000, description: 'Համազգեստ' }));
  const p = { ids: [id], amounts: { [id]: 4000 }, method: 'card', paidAt: '2026-02-01', hdm: hdm({ full: { [id]: 5000 } }) };
  assert.deepEqual(ok(service.call('charges.markPaid', p)).ids, [id]);
  assert.deepEqual([row(db, id).amount, row(db, id).hdm_receipt, row(db, id).hdm_full], [4000, '77', 5000]);
  const again = ok(service.call('charges.markPaid', { ...p, hdm: { ...p.hdm, again: true } }));
  assert.deepEqual([again.ids, again.total], [[id], 4000]);
});

test('create with «hdm»: the same, also days later; another receipt is another payment', () => {
  const { service, db } = makeService();
  const { studentId } = seed(service);
  const p = { studentId, kind: 'other', amount: 5000, description: 'Համազգեստ', paid: true, method: 'cash', paidAt: '2026-02-01', hdm: hdm({ full: 5000 }) };
  const { id } = ok(service.call('charges.create', p));
  assert.equal(row(db, id).hdm_receipt, '77');
  db.exec('DELETE FROM rpc_requests');
  assert.equal(ok(service.call('charges.create', { ...p, hdm: { ...p.hdm, again: true } })).id, id);
  assert.equal(count(db), 1);
  assert.notEqual(ok(service.call('charges.create', { ...p, hdm: { ...p.hdm, receipt: '78', again: true } })).id, id);
  assert.equal(count(db), 2);
});

test('without «hdm» nothing changes: no receipt number, no receiptSaved', () => {
  const { service, db } = makeService();
  const { studentId } = seed(service);
  const r = ok(service.call('charges.payMonths', { studentId, periods: ['2026-01'], amount: 30000, method: 'cash', paidAt: '2026-01-05' }));
  assert.equal(r.receiptSaved, undefined);
  assert.equal(row(db, r.ids[0]).hdm_receipt, null);
});

// ---- the window's save step (src/hdmSave.mjs)
test('savePrinted: one call on a current main computer; an older one gets the receipt number in a second call', async () => {
  const { savePrinted } = await import('../src/hdmSave.mjs');
  const { service, db } = makeService();
  const { studentId } = seed(service);
  const calls = [];
  const rpc = (old) => async (method, params) => {
    calls.push(method);
    const { hdm: _h, ...rest } = params;
    return ok(service.call(method, old ? rest : params));
  };
  const save = (period) => ({ method: 'charges.payMonths', params: { studentId, periods: [period], amount: 30000, method: 'cash', paidAt: '2026-02-01' }, full: { [period]: 40000 } });
  const a = await savePrinted(rpc(false), save('2026-01'), RESULT);
  assert.deepEqual(calls.splice(0), ['charges.payMonths']);
  const b = await savePrinted(rpc(true), save('2026-02'), RESULT);
  assert.deepEqual(calls.splice(0), ['charges.payMonths', 'charges.setReceipt']);
  for (const r of [a, b]) assert.deepEqual([row(db, r.ids[0]).hdm_receipt, row(db, r.ids[0]).hdm_full], ['77', 40000]);
});

test('savePrinted after a restart: the payment keeps the day the receipt was printed', async () => {
  const { savePrinted } = await import('../src/hdmSave.mjs');
  const { service, db } = makeService();
  const { studentId } = seed(service);
  const at = new Date(2026, 1, 3, 23, 30).toISOString();
  const save = { method: 'charges.create', params: { studentId, kind: 'other', amount: 5000, description: 'x', paid: true, method: 'cash' }, full: 5000 };
  const rpc = async (m, p) => ok(service.call(m, p));
  const a = await savePrinted(rpc, save, RESULT, { again: true, at });
  const b = await savePrinted(rpc, save, RESULT, { again: true, at });
  assert.equal(a.id, b.id);
  assert.equal(row(db, a.id).paid_at, '2026-02-03');
});
