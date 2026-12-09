// Plan 4 findings that had to be fixed before ENFORCE can be switched on: F2 (an old activation file must not restart the
// offline timer), F6 (a call without a PC id must not skip the PC limit), F7 (bringing a stopped student back must respect
// the student limit). F3 (a club with no licence keeps its core modules writable) is a recorded decision, pinned here too.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const network = require('../electron/network');
const { makeService, ok } = require('./helpers');
const { defaultSigner, keyPayload, activationPayload } = require('./helpers/licenceKeys');
const { createLicenceStore } = require('../electron/licence/store');
const { createLicenceManager } = require('../electron/licence/manager');

const state = (over = {}) => ({ status: 'licensed', features: '*', maxPcs: null, maxStudents: null, warnings: [], ...over });
const make = (initial) => {
  const box = { state: initial };
  const r = makeService({}, undefined, { licence: () => box.state, licenceEnforce: true });
  return { ...r, box };
};
const student = (groupId, n, over = {}) => ({ first_name: `Ա${n}`, last_name: 'Տ', group_id: groupId, monthly_fee: 30000, status: 'active', join_date: '2026-01-01', ...over });
const listed = (service) => ok(service.call('students.list', {}));

// ---------- F7 ----------

test('F7: bringing a stopped student back is refused at the student limit, allowed below it', () => {
  const { service } = make(state({ maxStudents: 2 }));
  const g = ok(service.call('groups.save', { name: 'A', monthly_fee: 30000, championship: 0 })).id;
  ok(service.call('students.save', student(g, 1)));
  ok(service.call('students.save', student(g, 2)));
  const stopped = listed(service).find((s) => s.first_name === 'Ա1');
  ok(service.call('students.save', { ...student(g, 1), id: stopped.id, version: stopped.version, status: 'inactive' }));
  ok(service.call('students.save', student(g, 3))); // the free place is taken by a new one
  const back = listed(service).find((s) => s.first_name === 'Ա1');
  assert.equal(service.call('students.save', { ...student(g, 1), id: back.id, version: back.version, status: 'active' }).error, 'LICENCE_LIMIT_STUDENTS');
  // a stopped student can still be edited while it stays stopped
  ok(service.call('students.save', { ...student(g, 1), id: back.id, version: back.version, status: 'inactive', phone: '091' }));
});

test('F7: reactivating below the limit works', () => {
  const { service } = make(state({ maxStudents: 3 }));
  const g = ok(service.call('groups.save', { name: 'A', monthly_fee: 30000, championship: 0 })).id;
  ok(service.call('students.save', student(g, 1, { status: 'inactive' })));
  const s = listed(service)[0];
  ok(service.call('students.save', { ...student(g, 1), id: s.id, version: s.version, status: 'active' }));
});

const individual = (over = {}) => ({
  first_name: 'Դավիթ', last_name: 'Ն', parent_first_name: 'Ա', birth_year: 2013, parent_phone: '094828820',
  coach: 'Տ', service: 'Ֆուտբոլ անհ. 4', join_date: '2026-12-01', ...over,
});

test('F7: an individual student counts too: a new one is refused at the limit, and a stopped one cannot order again', () => {
  const { service } = make(state({ maxStudents: 1 }));
  const first = ok(service.call('individual.save', individual()));
  assert.equal(service.call('individual.save', individual({ first_name: 'Բ' })).error, 'LICENCE_LIMIT_STUDENTS');
  const s = ok(service.call('individual.get', { id: first.id }));
  ok(service.call('individual.save', { ...s, status: 'inactive' }));
  ok(service.call('individual.save', individual({ first_name: 'Գ' }))); // the place is free again
  assert.equal(service.call('individual.addToMonth', { studentId: first.id, month: '2027-01' }).error, 'LICENCE_LIMIT_STUDENTS');
  const again = ok(service.call('individual.get', { id: first.id }));
  assert.equal(service.call('individual.save', { ...again, status: 'active' }).error, 'LICENCE_LIMIT_STUDENTS');
});

// ---------- F3 (decision) ----------

test('F3: a club with no licence keeps its core modules writable (only sellable features are locked)', () => {
  const { service } = make({ status: 'none', features: [], maxStudents: null, warnings: [] });
  ok(service.call('groups.save', { name: 'A', monthly_fee: 30000, championship: 0 }));
  assert.equal(service.call('schedule.get', { dates: ['2026-12-07'] }).error, 'FEATURE_LOCKED');
});

// ---------- F6 ----------

const rpc = (port, headers) => fetch(`http://127.0.0.1:${port}/rpc`, {
  method: 'POST', headers: { 'x-fc-key': 'k', 'content-type': 'application/json', ...headers }, body: JSON.stringify({ method: 'students.list' }),
}).then((r) => r.json());

test('F6: a call without a PC id reaches admitClient (so a limit cannot be skipped by leaving the header out)', async () => {
  const seen = [];
  const port = 41000 + Math.floor(Math.random() * 20000);
  const host = await network.startHost({
    service: { call: () => ({ ok: true, result: 1 }) }, port, getKey: () => 'k', getVersion: () => 1, getInfo: () => ({}),
    admitClient: (c) => { seen.push(c.pcId); return c.pcId ? { ok: true } : { ok: false, error: 'LICENCE_LIMIT_PCS' }; },
  });
  try {
    assert.deepEqual(await rpc(port, { 'x-fc-pc': 'pc-a' }), { ok: true, result: 1 });
    assert.deepEqual(await rpc(port, {}), { ok: false, error: 'LICENCE_LIMIT_PCS' });
    assert.deepEqual(seen, ['pc-a', null]);
  } finally {
    host.close();
  }
});

// ---------- F2 ----------

const MID = 'e'.repeat(64);
const PUB = defaultSigner.publicKeyPem;
const actFor = (activatedAt) => defaultSigner.makeActivation(activationPayload({ machineId: MID, activatedAt }, keyPayload({})));
function setup(clock) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-f2-'));
  const store = createLicenceStore({ dir });
  const time = { now: new Date(clock) };
  const client = { activate: async () => ({ ok: false, error: 'OFFLINE' }), check: async () => ({ ok: false, error: 'OFFLINE' }) };
  const mgr = createLicenceManager({ store, client, machineId: MID, publicKeyPem: PUB, now: () => time.now });
  return { store, mgr, time };
}

test('F2: importing an old activation file does not restart the offline timer; a fresh one does', async () => {
  const { store, mgr, time } = setup('2027-02-15T08:00:00.000Z');
  store.saveActivation(actFor('2026-12-09'));
  store.saveMemo({ lastSeen: '2027-02-15', lastOnline: '2026-12-09T08:00:00.000Z', revoked: false }); // 68 days offline: read-only
  assert.equal(mgr.state().status, 'readonly');
  const old = await mgr.importActivationFile(actFor('2026-12-09'));
  assert.equal(old.ok, true);
  assert.equal(store.readMemo().lastOnline, '2026-12-09T08:00:00.000Z');
  assert.equal(mgr.state().status, 'readonly');
  const fresh = await mgr.importActivationFile(actFor('2027-02-15'));
  assert.equal(fresh.ok, true);
  assert.equal(mgr.state().status, 'licensed');
  assert.equal(time.now.toISOString().slice(0, 10), '2027-02-15');
});

test('F2: importing an activation file never clears a revoked mark', async () => {
  const { store, mgr } = setup('2026-12-20T08:00:00.000Z');
  store.saveActivation(actFor('2026-12-09'));
  store.saveMemo({ lastSeen: '2026-12-20', lastOnline: '2026-12-20T08:00:00.000Z', revoked: true });
  await mgr.importActivationFile(actFor('2026-12-09'));
  assert.equal(store.readMemo().revoked, true);
});
