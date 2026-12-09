const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { defaultSigner, keyPayload, activationPayload } = require('./helpers/licenceKeys');

const mine = (k) => k.startsWith('licence.') || /^error\.(FEATURE_LOCKED|LICENCE_)/.test(k);

test('every licence text exists in both English and Armenian, and the codes the screen can show are all there', async () => {
  const { dictionaries } = await import('../electron/locales.mjs');
  const en = Object.keys(dictionaries.en).filter(mine).sort();
  const hy = Object.keys(dictionaries.hy).filter(mine).sort();
  assert.deepEqual(hy, en);
  for (const k of [
    'licence.tab', 'licence.intro', 'licence.locked', 'error.FEATURE_LOCKED', 'error.LICENCE_READONLY', 'error.LICENCE_LIMIT_PCS', 'error.LICENCE_LIMIT_STUDENTS',
    ...['licensed', 'warning', 'readonly', 'unactivated', 'none'].map((s) => `licence.s.${s}`),
    ...['BAD_FORMAT', 'BAD_SIGNATURE', 'WRONG_MACHINE', 'ALREADY_ACTIVATED', 'REVOKED', 'UNKNOWN_KEY', 'OFFLINE', 'BAD_RESPONSE', 'HOST_ONLY', 'FORBIDDEN'].map((c) => `licence.err.${c}`),
    ...['EXPIRED', 'ENDS_SOON', 'OFFLINE_SOON', 'OFFLINE_TOO_LONG', 'CLOCK_BACK', 'REVOKED'].map((w) => `licence.w.${w}`),
  ]) {
    assert.ok(dictionaries.en[k], `en ${k}`);
    assert.ok(dictionaries.hy[k], `hy ${k}`);
  }
});

test('isFeatureLocked: only an id listed in settings.licenceLocked is locked; a missing list locks nothing', async () => {
  const { isFeatureLocked } = await import('../src/licenceLock.mjs');
  assert.equal(isFeatureLocked({ licenceLocked: ['schedule'] }, 'schedule'), true);
  assert.equal(isFeatureLocked({ licenceLocked: ['schedule'] }, 'other'), false);
  assert.equal(isFeatureLocked({}, 'schedule'), false);
  assert.equal(isFeatureLocked(null, 'schedule'), false);
  assert.equal(isFeatureLocked({ licenceLocked: 'schedule' }, 'schedule'), false);
});

test('the status shown to every user never contains the key or the activation text', async () => {
  const { createLicenceStore } = require('../electron/licence/store');
  const { createLicenceManager } = require('../electron/licence/manager');
  const MID = '9'.repeat(64);
  const key = defaultSigner.makeKey(keyPayload());
  const act = defaultSigner.makeActivation(activationPayload({ machineId: MID }));
  const store = createLicenceStore({ dir: fs.mkdtempSync(path.join(os.tmpdir(), 'fc-scr-')) });
  store.savePending(key);
  store.saveActivation(act);
  const mgr = createLicenceManager({ store, client: { activate: async () => ({ ok: false, error: 'OFFLINE' }), check: async () => ({ ok: false, error: 'OFFLINE' }) }, machineId: MID, publicKeyPem: defaultSigner.publicKeyPem, now: () => new Date('2026-12-09T08:00:00Z') });
  await mgr.start();
  const text = JSON.stringify(mgr.state());
  assert.ok(!text.includes(key.slice(8, 40)), 'key text leaked');
  assert.ok(!text.includes(act.slice(8, 40)), 'activation text leaked');
});

test('the Licence tab no longer shows this computer\'s code (owner decision: not shown to the club)', () => {
  const fs = require('fs');
  const path = require('path');
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'components', 'Licence.jsx'), 'utf8');
  assert.ok(!/machineCode|licence\.copy|clipboard/.test(src));
  const locales = fs.readFileSync(path.join(__dirname, '..', 'electron', 'locales.mjs'), 'utf8');
  assert.ok(!/'licence\.machineCode/.test(locales));
});
