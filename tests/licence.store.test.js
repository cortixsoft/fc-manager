const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createLicenceStore } = require('../electron/licence/store');

const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'fc-licence-'));
const ACT = path.join('licence.activation.json');

test('save then read returns the same text', () => {
  const dir = tmpDir();
  const s = createLicenceStore({ dir });
  s.saveActivation('FCA1.abc.def');
  assert.equal(s.readActivation(), 'FCA1.abc.def');
  assert.equal(createLicenceStore({ dir }).readActivation(), 'FCA1.abc.def');
});

test('main file truncated to 0 bytes: read returns the previous text from the backup', () => {
  const dir = tmpDir();
  const s = createLicenceStore({ dir });
  s.saveActivation('FCA1.first.sig');
  s.saveActivation('FCA1.second.sig'); // the first one is now the .bak
  fs.writeFileSync(path.join(dir, ACT), ''); // power cut mid-write
  assert.equal(s.readActivation(), 'FCA1.first.sig');
});

test('main file missing but a finished .tmp exists: read returns it', () => {
  const dir = tmpDir();
  const s = createLicenceStore({ dir });
  s.saveActivation('FCA1.one.sig');
  fs.renameSync(path.join(dir, ACT), path.join(dir, ACT + '.tmp'));
  assert.equal(s.readActivation(), 'FCA1.one.sig');
});

test('no file: readActivation() is null', () => {
  assert.equal(createLicenceStore({ dir: tmpDir() }).readActivation(), null);
});

test('pending key: save, read, clear; clearing twice is fine; a trailing newline from the installer is trimmed', () => {
  const dir = tmpDir();
  const s = createLicenceStore({ dir });
  assert.equal(s.readPending(), null);
  fs.writeFileSync(path.join(dir, 'licence.pending'), 'FCL1.k.s\r\n'); // as the installer writes it
  assert.equal(s.readPending(), 'FCL1.k.s');
  s.savePending('FCL1.other.s');
  assert.equal(s.readPending(), 'FCL1.other.s');
  s.clearPending();
  s.clearPending();
  assert.equal(s.readPending(), null);
});

test('memo with garbage content reads as empty; a good memo round-trips', () => {
  const dir = tmpDir();
  const s = createLicenceStore({ dir });
  assert.deepEqual(s.readMemo(), { lastSeen: null, lastOnline: null, revoked: false });
  fs.writeFileSync(path.join(dir, 'licence.memo.json'), '{{{ not json');
  assert.deepEqual(s.readMemo(), { lastSeen: null, lastOnline: null, revoked: false });
  s.saveMemo({ lastSeen: '2026-12-09', lastOnline: '2026-12-09T10:00:00.000Z', revoked: false });
  assert.deepEqual(s.readMemo(), { lastSeen: '2026-12-09', lastOnline: '2026-12-09T10:00:00.000Z', revoked: false });
  fs.writeFileSync(path.join(dir, 'licence.memo.json'), JSON.stringify({ lastSeen: 5, lastOnline: {} }));
  assert.deepEqual(s.readMemo(), { lastSeen: null, lastOnline: null, revoked: false });
});

test('files are written inside dir only', () => {
  const dir = tmpDir();
  const s = createLicenceStore({ dir });
  s.saveActivation('x');
  s.savePending('y');
  s.saveMemo({ lastSeen: '2026-12-09', lastOnline: null });
  const names = fs.readdirSync(dir).filter((f) => !f.endsWith('.bak')).sort();
  assert.deepEqual(names, ['licence.activation.json', 'licence.memo.json', 'licence.pending']);
});
