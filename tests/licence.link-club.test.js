// A club the owner added by hand in the panel is joined by the host that installs with its licence: the app tells the
// server which licence it runs under when it registers (server: register.js manualClubFor).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { defaultSigner, keyPayload, activationPayload } = require('./helpers/licenceKeys');
const { createLicenceStore } = require('../electron/licence/store');
const { createLicenceManager } = require('../electron/licence/manager');
const { evaluate } = require('../electron/licence/state');
const { createTelemetry } = require('../electron/telemetry/runtime');

const MID = 'e'.repeat(64);
const PUB = defaultSigner.publicKeyPem;
const act = (machineId = MID) => defaultSigner.makeActivation(activationPayload({ machineId, activatedAt: '2026-12-09' }, keyPayload({ id: 'lic_abc123' })));
const KEY = defaultSigner.makeKey(keyPayload({ id: 'lic_abc123' }));

function setup(client) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-link-'));
  const store = createLicenceStore({ dir });
  const fake = client || { activate: async () => ({ ok: false, error: 'OFFLINE' }), check: async () => ({ ok: false, error: 'OFFLINE' }) };
  const mgr = createLicenceManager({ store, client: fake, machineId: MID, publicKeyPem: PUB, now: () => new Date('2026-12-09T08:00:00.000Z') });
  return { store, mgr };
}

test('the licence state carries the licence id only while the licence is this PC\'s own', () => {
  const ok = evaluate({ activation: { machineId: MID, activatedAt: '2026-12-09', licence: { id: 'lic_abc123', type: 'lifetime', features: '*' } }, machineId: MID, now: '2026-12-09' });
  assert.equal(ok.licenceId, 'lic_abc123');
  const other = evaluate({ activation: { machineId: 'f'.repeat(64), licence: { id: 'lic_abc123', type: 'lifetime', features: '*' } }, machineId: MID, now: '2026-12-09' });
  assert.equal(other.licenceId, null);
  assert.equal(evaluate({ activation: null, machineId: MID, now: '2026-12-09' }).licenceId, null);
});

test('settled(): false until the first start() has tried the pending key, true after (online or offline)', async () => {
  const offline = setup();
  assert.equal(offline.mgr.settled(), false);
  offline.store.savePending(KEY);
  await offline.mgr.start();
  assert.equal(offline.mgr.settled(), true);
  const online = setup({ activate: async () => ({ ok: true, activation: act() }), check: async () => ({ ok: false, error: 'OFFLINE' }) });
  online.store.savePending(KEY);
  await online.mgr.start();
  assert.equal(online.mgr.settled(), true);
  assert.equal(online.mgr.state().licenceId, 'lic_abc123');
});

// ---------- telemetry hands the licence id to the sender and waits for the licence to settle ----------

function telemetry(extra, hold) {
  const config = { pcId: 'pc-1' };
  let sender;
  const timers = [];
  const t = createTelemetry({
    appVersion: '1.0.0', url: 'https://x.example', getConfig: () => config, saveConfig: () => {},
    createSender: (deps) => { sender = { deps, start() {}, async stop() {}, state: () => ({}) }; return sender; },
    setTimer: (fn, ms) => { timers.push({ fn, ms }); return timers[timers.length - 1]; }, clearTimer() {}, gen: () => 'g',
  });
  t.start({ role: 'host', ...(hold ? { holdRegistration: hold } : {}), makeQueue: () => ({ size: () => ({ rows: 0 }) }), identityExtra: () => ({ clubHostId: 'club-1', clubName: 'C', ...extra }) });
  timers[0].fn(); // the sender is built when the start delay ends
  return () => sender.deps.getIdentity();
}

test('getIdentity passes the licence id; without one it is absent', () => {
  assert.equal(telemetry({ licenceId: 'lic_abc123' })().licenceId, 'lic_abc123');
  assert.equal(telemetry({})().licenceId, undefined);
});

test('getIdentity is not ready while the licence is still settling (registration waits for the activation)', () => {
  let hold = true;
  const get = telemetry({ licenceId: null }, () => hold);
  assert.throws(() => get(), /identity not ready/);
  hold = false;
  assert.equal(get().clubHostId, 'club-1');
});
