const test = require('node:test');
const assert = require('node:assert/strict');
const { defaultSigner, keyPayload, activationPayload } = require('./helpers/licenceKeys');
const { machineId } = require('../electron/licence/machineId');
const { createLicenceClient } = require('../electron/licence/client');

const MID = 'c'.repeat(64);
const KEY = defaultSigner.makeKey(keyPayload());
const goodActivation = (over = {}) => defaultSigner.makeActivation(activationPayload({ machineId: MID, ...over }));

const reg = (guid) => `\r\nHKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Cryptography\r\n    MachineGuid    REG_SZ    ${guid}\r\n\r\n`;

test('machineId reads the MachineGuid through the injected exec and returns 64 stable hex chars', () => {
  const exec = () => reg('4C4C4544-0042-4210-8032-B8C04F574A32');
  const a = machineId({ exec });
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.equal(machineId({ exec }), a);
  assert.notEqual(machineId({ exec: () => reg('00000000-0000-0000-0000-000000000001') }), a);
  assert.equal(machineId({ exec: () => reg('4c4c4544-0042-4210-8032-b8c04f574a32') }), a); // case does not matter
});

test('machineId throws NO_MACHINE_ID when the guid cannot be read', () => {
  assert.throws(() => machineId({ exec: () => 'nothing here' }), /NO_MACHINE_ID/);
  assert.throws(() => machineId({ exec: () => { throw new Error('reg failed'); } }), /NO_MACHINE_ID/);
});

const reply = (status, body) => async () => ({ status, ok: status >= 200 && status < 300, json: async () => body });
const make = (fetch) => createLicenceClient({ baseUrl: 'https://panel.example/', fetch, machineId: MID, machineName: 'OFFICE-PC', publicKeyPem: defaultSigner.publicKeyPem });

test('activate sends key + machineId + machineName and returns the verified activation', async () => {
  let seen;
  const act = goodActivation();
  const c = make(async (url, init) => { seen = { url, init }; return reply(200, { activation: act })(); });
  const r = await c.activate(KEY);
  assert.equal(r.ok, true);
  assert.equal(r.activation, act);
  assert.equal(r.payload.machineId, MID);
  assert.equal(seen.url, 'https://panel.example/api/licence/activate');
  assert.deepEqual(JSON.parse(seen.init.body), { key: KEY, machineId: MID, machineName: 'OFFICE-PC' });
  assert.equal(seen.init.method, 'POST');
});

test('an activation with a bad signature is rejected even on a 200', async () => {
  const forged = require('./helpers/licenceKeys').createSigner().makeActivation(activationPayload({ machineId: MID }));
  assert.deepEqual(await make(reply(200, { activation: forged })).activate(KEY), { ok: false, error: 'BAD_SIGNATURE' });
});

test('an activation made for another machine is rejected (WRONG_MACHINE)', async () => {
  const other = goodActivation({ machineId: 'd'.repeat(64) });
  assert.deepEqual(await make(reply(200, { activation: other })).activate(KEY), { ok: false, error: 'WRONG_MACHINE' });
});

test('409 gives ALREADY_ACTIVATED with the other PC name and date', async () => {
  const r = await make(reply(409, { error: 'ALREADY_ACTIVATED', machineName: 'HOME-PC', activatedAt: '2026-11-01' })).activate(KEY);
  assert.deepEqual(r, { ok: false, error: 'ALREADY_ACTIVATED', detail: { machineName: 'HOME-PC', activatedAt: '2026-11-01' } });
});

test('403 gives REVOKED, 404 gives UNKNOWN_KEY', async () => {
  assert.equal((await make(reply(403, { error: 'REVOKED' })).activate(KEY)).error, 'REVOKED');
  assert.equal((await make(reply(404, { error: 'UNKNOWN_KEY' })).activate(KEY)).error, 'UNKNOWN_KEY');
});

test('a network failure, a timeout and a 5xx all give OFFLINE', async () => {
  assert.equal((await make(async () => { throw new Error('ENOTFOUND'); }).activate(KEY)).error, 'OFFLINE');
  assert.equal((await make(reply(502, {})).activate(KEY)).error, 'OFFLINE');
  assert.equal((await make(async () => ({ status: 200, ok: true, json: async () => { throw new Error('bad json'); } })).activate(KEY)).error, 'OFFLINE');
  assert.equal((await createLicenceClient({ baseUrl: '', fetch: reply(200, {}), machineId: MID, publicKeyPem: defaultSigner.publicKeyPem }).activate(KEY)).error, 'OFFLINE');
});

test('check sends the activation and returns the (re-signed) activation', async () => {
  let body;
  const fresh = goodActivation({ activatedAt: '2026-12-09' });
  const c = make(async (url, init) => { body = JSON.parse(init.body); assert.match(url, /\/api\/licence\/check$/); return reply(200, { activation: fresh })(); });
  const r = await c.check(goodActivation());
  assert.equal(r.ok, true);
  assert.equal(r.activation, fresh);
  assert.deepEqual(Object.keys(body).sort(), ['activation', 'machineId']);
  assert.equal((await make(reply(403, { error: 'REVOKED' })).check(goodActivation())).error, 'REVOKED');
});
