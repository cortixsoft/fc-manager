const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const network = require('../electron/network');
const { createPcRegistry } = require('../electron/licence/pcs');
const { createLicenceStore } = require('../electron/licence/store');

const DAY = 86400000;
const T0 = Date.UTC(2026, 11, 9, 8);
const memory = () => { let data = null; return { load: () => data, save: (d) => { data = JSON.parse(JSON.stringify(d)); }, peek: () => data }; };

test('maxPcs 3 means the Main PC plus 2 client PCs: the 3rd client is refused', () => {
  const reg = createPcRegistry({ ...memory(), now: () => T0 });
  assert.deepEqual(reg.admit('pc-a', { maxPcs: 3 }), { ok: true });
  assert.deepEqual(reg.admit('pc-b', { maxPcs: 3 }), { ok: true });
  assert.deepEqual(reg.admit('pc-c', { maxPcs: 3 }), { ok: false, error: 'LICENCE_LIMIT_PCS' });
});

test('maxPcs null is unlimited, maxPcs 1 allows no client PC', () => {
  const reg = createPcRegistry({ ...memory(), now: () => T0 });
  for (let i = 0; i < 20; i++) assert.equal(reg.admit(`pc-${i}`, { maxPcs: null }).ok, true);
  assert.equal(createPcRegistry({ ...memory(), now: () => T0 }).admit('x', { maxPcs: 1 }).ok, false);
});

test('a PC that reconnects after a power cut is not counted twice, even with a new registry on the saved data', () => {
  const m = memory();
  const a = createPcRegistry({ ...m, now: () => T0 });
  a.admit('pc-a', { maxPcs: 3 });
  a.admit('pc-b', { maxPcs: 3 });
  const b = createPcRegistry({ ...m, now: () => T0 + 60000 }); // host restarted
  assert.equal(b.admit('pc-a', { maxPcs: 3 }).ok, true);
  assert.equal(b.admit('pc-b', { maxPcs: 3 }).ok, true);
  assert.equal(b.admit('pc-c', { maxPcs: 3 }).ok, false);
});

test('a PC not seen for 30 days frees its place (a replaced PC)', () => {
  const m = memory();
  let now = T0;
  const reg = createPcRegistry({ ...m, now: () => now });
  reg.admit('old-pc', { maxPcs: 2 });
  assert.equal(reg.admit('new-pc', { maxPcs: 2 }).ok, false);
  now = T0 + 31 * DAY;
  assert.equal(reg.admit('new-pc', { maxPcs: 2 }).ok, true);
});

test('the file is written only when something changed (not on every call)', () => {
  let saves = 0;
  const m = memory();
  const reg = createPcRegistry({ load: m.load, save: (d) => { saves++; m.save(d); }, now: () => T0 });
  reg.admit('pc-a', { maxPcs: 3 });
  reg.admit('pc-a', { maxPcs: 3 });
  reg.admit('pc-a', { maxPcs: 3 });
  assert.equal(saves, 1);
});

test('a broken saved file starts empty and never throws', () => {
  const reg = createPcRegistry({ load: () => { throw new Error('boom'); }, save: () => { throw new Error('disk'); }, now: () => T0 });
  assert.equal(reg.admit('pc-a', { maxPcs: 3 }).ok, true);
});

test('the registry round-trips through the licence store file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-pcs-'));
  const store = createLicenceStore({ dir });
  createPcRegistry({ load: store.readPcs, save: store.savePcs, now: () => T0 }).admit('pc-a', { maxPcs: 2 });
  const again = createPcRegistry({ load: store.readPcs, save: store.savePcs, now: () => T0 });
  assert.equal(again.admit('pc-b', { maxPcs: 2 }).ok, false);
  assert.equal(again.admit('pc-a', { maxPcs: 2 }).ok, true);
});

// ---- the host refuses a client over the limit (the answer travels like any other error)
const rpc = (port, pc) => fetch(`http://127.0.0.1:${port}/rpc`, {
  method: 'POST', headers: { 'x-fc-key': 'k', 'x-fc-pc': pc, 'content-type': 'application/json' }, body: JSON.stringify({ method: 'students.list' }),
}).then((r) => r.json());

test('startHost: admitClient refuses an extra PC on /rpc, lets a known one through, never blocks /ping, refuses a call with no PC id while a limit applies', async () => {
  const reg = createPcRegistry({ ...memory(), now: () => T0 });
  const port = 41000 + Math.floor(Math.random() * 20000);
  const host = await network.startHost({
    service: { call: () => ({ ok: true, result: 1 }) }, port, getKey: () => 'k', getVersion: () => 1, getInfo: () => ({}),
    admitClient: (c) => reg.admit(c.pcId, { maxPcs: 2 }),
  });
  try {
    assert.deepEqual(await rpc(port, 'pc-a'), { ok: true, result: 1 });
    assert.deepEqual(await rpc(port, 'pc-b'), { ok: false, error: 'LICENCE_LIMIT_PCS' });
    assert.deepEqual(await rpc(port, 'pc-a'), { ok: true, result: 1 });
    assert.equal((await fetch(`http://127.0.0.1:${port}/ping`)).status, 200);
    const noHeader = await fetch(`http://127.0.0.1:${port}/rpc`, { method: 'POST', headers: { 'x-fc-key': 'k' }, body: JSON.stringify({ method: 'x' }) });
    assert.deepEqual(await noHeader.json(), { ok: false, error: 'LICENCE_LIMIT_PCS' }); // no PC id cannot skip a limit (F6)
  } finally {
    host.close();
  }
});
