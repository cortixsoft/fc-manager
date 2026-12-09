// Fixes from the whole-branch review of release A (findings 1-6).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { defaultSigner, keyPayload, activationPayload } = require('./helpers/licenceKeys');
const { createLicenceStore } = require('../electron/licence/store');
const { createLicenceManager } = require('../electron/licence/manager');
const { createLicenceClient } = require('../electron/licence/client');
const { createPcRegistry } = require('../electron/licence/pcs');
const { evaluate } = require('../electron/licence/state');
const { makeService, ok } = require('./helpers');

const MID = 'e'.repeat(64);
const PUB = defaultSigner.publicKeyPem;
const KEY = defaultSigner.makeKey(keyPayload());
const actFor = (licence = {}, over = {}) => defaultSigner.makeActivation(activationPayload({ machineId: MID, activatedAt: '2026-12-09', ...over }, keyPayload(licence)));
const offline = { activate: async () => ({ ok: false, error: 'OFFLINE' }), check: async () => ({ ok: false, error: 'OFFLINE' }) };
function setup(client = offline) {
  const store = createLicenceStore({ dir: fs.mkdtempSync(path.join(os.tmpdir(), 'fc-rf-')) });
  const mgr = createLicenceManager({ store, client, machineId: MID, publicKeyPem: PUB, now: () => new Date('2026-12-09T08:00:00.000Z') });
  return { store, mgr };
}

// ---- 1. the pending key is only deleted after the activation was really saved
test('activation that cannot be saved: the pending key stays and the answer is not a success', async () => {
  const { store, mgr } = setup({ activate: async () => ({ ok: true, activation: actFor() }), check: offline.check });
  store.saveActivation = () => { throw new Error('disk full'); };
  store.savePending(KEY);
  await mgr.start();
  assert.equal(store.readPending(), KEY);
  assert.notEqual(mgr.state().status, 'licensed');
  assert.deepEqual(await mgr.importKey(KEY), { ok: false, error: 'SAVE_FAILED' });
});

test('importKey offline when the pending key cannot be saved does not claim it was kept', async () => {
  const { store, mgr } = setup();
  store.savePending = () => { throw new Error('locked'); };
  assert.deepEqual(await mgr.importKey(KEY), { ok: false, error: 'SAVE_FAILED' });
});

// ---- 2. an activation's own date is a floor for the clock
test('memo deleted and the clock set back before the activation date: readonly CLOCK_BACK', () => {
  const act = activationPayload({ machineId: MID, activatedAt: '2026-12-09' }, keyPayload({ type: 'term', validUntil: '2026-12-31' }));
  const s = evaluate({ activation: act, machineId: MID, now: '2026-11-01', lastSeen: null, lastOnline: null });
  assert.equal(s.status, 'readonly');
  assert.ok(s.warnings.includes('CLOCK_BACK'));
  // one day behind the server's date is tolerated (time zones, a slightly slow clock)
  assert.notEqual(evaluate({ activation: act, machineId: MID, now: '2026-12-08', lastSeen: null, lastOnline: null }).status, 'readonly');
});

// ---- 3. a good server check repairs a wrong clock seen once
test('a successful check resets lastSeen to the server date, so one wrong boot date does not lock the club', async () => {
  const client = { activate: offline.activate, check: async () => ({ ok: true, activation: actFor(), serverTime: '2026-12-09T07:59:00.000Z' }) };
  const { store, mgr } = setup(client);
  store.saveActivation(actFor());
  store.saveMemo({ lastSeen: '2027-03-01', lastOnline: null, revoked: false });
  await mgr.start();
  assert.equal(store.readMemo().lastSeen, '2026-12-09');
  assert.equal(mgr.state().status, 'licensed');
});

test('without a server time the latest date still only moves forward', async () => {
  const client = { activate: offline.activate, check: async () => ({ ok: true, activation: actFor() }) };
  const { store, mgr } = setup(client);
  store.saveActivation(actFor());
  store.saveMemo({ lastSeen: '2027-03-01', lastOnline: null, revoked: false });
  await mgr.start();
  assert.equal(store.readMemo().lastSeen, '2027-03-01');
});

// ---- 4. never send or believe things it should not
test('a licence made for another PC is not sent to the server and is not shown as cancelled', async () => {
  let called = 0;
  const client = { activate: offline.activate, check: async () => { called++; return { ok: false, error: 'REVOKED' }; } };
  const { store, mgr } = setup(client);
  store.saveActivation(actFor({}, { machineId: 'f'.repeat(64) }));
  await mgr.refresh();
  assert.equal(called, 0);
  assert.equal(mgr.state().status, 'unactivated');
});

const reply = (status, body) => async () => ({ status, ok: status >= 200 && status < 300, json: async () => body });
const client = (fetch) => createLicenceClient({ baseUrl: 'https://s.example', fetch, machineId: MID, publicKeyPem: PUB });

test('a 403 / 404 / 409 without the server\'s own error code (a proxy page) is just OFFLINE', async () => {
  for (const status of [403, 404, 409]) {
    assert.equal((await client(reply(status, { message: 'Forbidden by proxy' })).activate(KEY)).error, 'OFFLINE', String(status));
    assert.equal((await client(reply(status, null)).check(actFor())).error, 'OFFLINE', String(status));
  }
});

test('the server time travels back with an activation', async () => {
  const r = await client(reply(200, { activation: actFor(), serverTime: '2026-12-09T07:59:00.000Z' })).check(actFor());
  assert.equal(r.serverTime, '2026-12-09T07:59:00.000Z');
});

test('a 404 for the key never makes the manager delete the installer\'s pending key when it was only a proxy page', async () => {
  const { store, mgr } = setup(client(reply(404, { message: 'no route' })));
  store.savePending(KEY);
  await mgr.start();
  assert.equal(store.readPending(), KEY);
});

// ---- 5. a retried write whose answer was lost gets its saved answer, even if the licence went read-only meanwhile
test('read-only does not stop a repeated request (same request id) from getting its saved answer', () => {
  const box = { state: { status: 'licensed', features: '*', maxPcs: null, maxStudents: null, warnings: [] } };
  const { service } = makeService({}, undefined, { licence: () => box.state, licenceEnforce: true });
  const first = service.call('groups.save', { name: 'Z', monthly_fee: 1, championship: 0 }, { rid: 'rid-1' });
  const id = ok(first).id;
  box.state = { ...box.state, status: 'readonly' };
  const again = service.call('groups.save', { name: 'Z', monthly_fee: 1, championship: 0 }, { rid: 'rid-1' });
  assert.deepEqual(ok(again), { id });
  assert.equal(service.call('groups.save', { name: 'Y', monthly_fee: 1, championship: 0 }, { rid: 'rid-2' }).error, 'LICENCE_READONLY');
});

// ---- 6. while no limit applies (release A, unlimited licence) the registry records nothing
test('admit with no limit records nothing, so a PC list is not filled before the limit exists', () => {
  let saves = 0;
  const reg = createPcRegistry({ load: () => null, save: () => { saves++; }, now: () => Date.UTC(2026, 11, 9) });
  for (let i = 0; i < 10; i++) assert.equal(reg.admit(`pc-${i}`, { maxPcs: null }).ok, true);
  assert.equal(saves, 0);
  // the first PCs to connect once a limit applies take the places
  assert.equal(reg.admit('pc-0', { maxPcs: 2 }).ok, true);
  assert.equal(reg.admit('pc-1', { maxPcs: 2 }).ok, false);
});
