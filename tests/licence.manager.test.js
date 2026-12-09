const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { defaultSigner, keyPayload, activationPayload } = require('./helpers/licenceKeys');
const { createLicenceStore } = require('../electron/licence/store');
const { createLicenceManager } = require('../electron/licence/manager');

const MID = 'e'.repeat(64);
const PUB = defaultSigner.publicKeyPem;
const KEY = defaultSigner.makeKey(keyPayload());
const actFor = (licence = {}, over = {}) => defaultSigner.makeActivation(activationPayload({ machineId: MID, activatedAt: '2026-12-09', ...over }, keyPayload(licence)));

function setup({ client, clock = '2026-12-09T08:00:00.000Z', dir } = {}) {
  const d = dir || fs.mkdtempSync(path.join(os.tmpdir(), 'fc-mgr-'));
  const store = createLicenceStore({ dir: d });
  const time = { now: new Date(clock) };
  const fake = client || { activate: async () => ({ ok: false, error: 'OFFLINE' }), check: async () => ({ ok: false, error: 'OFFLINE' }) };
  const mgr = createLicenceManager({ store, client: fake, machineId: MID, publicKeyPem: PUB, now: () => time.now });
  return { dir: d, store, mgr, time, again: (c) => createLicenceManager({ store: createLicenceStore({ dir: d }), client: c || fake, machineId: MID, publicKeyPem: PUB, now: () => time.now }) };
}
const activates = (text) => ({ activate: async () => ({ ok: true, activation: text }), check: async () => ({ ok: false, error: 'OFFLINE' }) });

test('a pending key at start is verified, activated, saved, and the pending file is cleared', async () => {
  const act = actFor();
  const { store, mgr } = setup({ client: activates(act) });
  store.savePending(KEY);
  await mgr.start();
  assert.equal(store.readActivation(), act);
  assert.equal(store.readPending(), null);
  assert.equal(mgr.state().status, 'licensed');
  assert.equal(mgr.state().features, '*');
});

test('ALREADY_ACTIVATED keeps the pending key and shows unactivated with the other PC name', async () => {
  const client = { activate: async () => ({ ok: false, error: 'ALREADY_ACTIVATED', detail: { machineName: 'HOME-PC', activatedAt: '2026-11-01' } }), check: async () => ({ ok: false, error: 'OFFLINE' }) };
  const { store, mgr } = setup({ client });
  store.savePending(KEY);
  await mgr.start();
  const s = mgr.state();
  assert.equal(s.status, 'unactivated');
  assert.equal(s.club, 'Pyunik');
  assert.deepEqual(s.error, { code: 'ALREADY_ACTIVATED', detail: { machineName: 'HOME-PC', activatedAt: '2026-11-01' } });
  assert.equal(store.readPending(), KEY);
  assert.equal(store.readActivation(), null);
});

test('a bad pending key is dropped (it must not retry forever) and reported', async () => {
  const { store, mgr } = setup();
  store.savePending('FCL1.junk.junk');
  await mgr.start();
  assert.equal(store.readPending(), null);
  assert.equal(mgr.state().status, 'none');
  assert.equal(mgr.state().error.code, 'BAD_FORMAT');
});

test('server offline at start with a valid saved activation: licensed, no error', async () => {
  const { store, mgr } = setup();
  store.saveActivation(actFor());
  await mgr.start();
  assert.equal(mgr.state().status, 'licensed');
  assert.equal(mgr.state().error, null);
});

test('refresh success stores lastOnline and a re-signed activation (an upgrade is picked up)', async () => {
  const upgraded = actFor({ features: ['schedule'], type: 'term', validUntil: '2027-12-09' }, { activatedAt: '2026-12-10' });
  const client = { activate: async () => ({ ok: false, error: 'OFFLINE' }), check: async () => ({ ok: true, activation: upgraded }) };
  const { store, mgr } = setup({ client });
  store.saveActivation(actFor());
  await mgr.start();
  const s = await mgr.refresh();
  assert.deepEqual(s.features, ['schedule']);
  assert.equal(store.readActivation(), upgraded);
  assert.equal(store.readMemo().lastOnline, '2026-12-09T08:00:00.000Z');
});

test('REVOKED from the server gives readonly, and stays readonly after a restart', async () => {
  const client = { activate: async () => ({ ok: false, error: 'OFFLINE' }), check: async () => ({ ok: false, error: 'REVOKED' }) };
  const { store, mgr, again } = setup({ client });
  store.saveActivation(actFor());
  await mgr.start();
  assert.equal(mgr.state().status, 'readonly');
  assert.ok(mgr.state().warnings.includes('REVOKED'));
  const next = again(client);
  await next.start();
  assert.equal(next.state().status, 'readonly');
});

test('a later successful check clears a revoked mark (the licence was re-issued)', async () => {
  let revoked = true;
  const fresh = actFor({}, { activatedAt: '2026-12-09' });
  const client = { activate: async () => ({ ok: false, error: 'OFFLINE' }), check: async () => (revoked ? { ok: false, error: 'REVOKED' } : { ok: true, activation: fresh }) };
  const { store, mgr } = setup({ client });
  store.saveActivation(actFor());
  await mgr.refresh();
  assert.equal(mgr.state().status, 'readonly');
  revoked = false;
  await mgr.refresh();
  assert.equal(mgr.state().status, 'licensed');
});

test('importKey with a bad key returns BAD_SIGNATURE and saves nothing', async () => {
  const other = require('./helpers/licenceKeys').createSigner().makeKey(keyPayload());
  const { store, mgr } = setup();
  assert.deepEqual(await mgr.importKey(other), { ok: false, error: 'BAD_SIGNATURE' });
  assert.deepEqual(await mgr.importKey('nonsense'), { ok: false, error: 'BAD_FORMAT' });
  assert.equal(store.readActivation(), null);
  assert.equal(store.readPending(), null);
});

test('importKey with a good key activates it; offline it is kept as pending to activate later', async () => {
  const act = actFor();
  const on = setup({ client: activates(act) });
  const r = await on.mgr.importKey(KEY);
  assert.equal(r.ok, true);
  assert.equal(r.state.status, 'licensed');
  const off = setup();
  assert.deepEqual(await off.mgr.importKey(KEY), { ok: false, error: 'OFFLINE', pending: true });
  assert.equal(off.store.readPending(), KEY);
});

test('importActivationFile for another machine returns WRONG_MACHINE; for this one it is saved and counts as fresh', async () => {
  const other = defaultSigner.makeActivation(activationPayload({ machineId: 'f'.repeat(64) }));
  const { store, mgr } = setup();
  assert.deepEqual(await mgr.importActivationFile(other), { ok: false, error: 'WRONG_MACHINE' });
  assert.equal(store.readActivation(), null);
  const r = await mgr.importActivationFile(actFor());
  assert.equal(r.ok, true);
  assert.equal(store.readMemo().lastOnline, '2026-12-09T08:00:00.000Z');
});

test('lastSeen only moves forward and is saved; a clock set back shows readonly', async () => {
  const { store, mgr, time } = setup();
  store.saveActivation(actFor());
  await mgr.start();
  assert.equal(store.readMemo().lastSeen, '2026-12-09');
  time.now = new Date('2026-12-12T08:00:00.000Z');
  mgr.tick();
  assert.equal(store.readMemo().lastSeen, '2026-12-12');
  time.now = new Date('2026-12-10T08:00:00.000Z');
  mgr.tick();
  assert.equal(store.readMemo().lastSeen, '2026-12-12');
  assert.equal(mgr.state().status, 'readonly');
  assert.ok(mgr.state().warnings.includes('CLOCK_BACK'));
});

test('a broken store never throws out of start(), refresh() or state()', async () => {
  const bad = { readActivation: () => { throw new Error('x'); }, saveActivation: () => { throw new Error('x'); }, readPending: () => { throw new Error('x'); },
    savePending: () => { throw new Error('x'); }, clearPending: () => { throw new Error('x'); }, readMemo: () => { throw new Error('x'); }, saveMemo: () => { throw new Error('x'); } };
  const mgr = createLicenceManager({ store: bad, client: { activate: async () => { throw new Error('net'); }, check: async () => { throw new Error('net'); } }, machineId: MID, publicKeyPem: PUB, now: () => new Date('2026-12-09T08:00:00Z') });
  await mgr.start();
  await mgr.refresh();
  assert.equal(mgr.state().status, 'none');
});
