// The installer's key check (installer/fcm-installer.ps1, Windows PowerShell 5.1) must give the same verdicts as the
// app's own electron/licence/format.js, for keys pasted the way people paste them.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const { readKey } = require('../electron/licence/format');
const { createSigner, keyPayload } = require('./helpers/licenceKeys');
const vectors = require('./fixtures/licence-vectors.json');

const SCRIPT = path.join(__dirname, '..', 'installer', 'fcm-installer.ps1');
const hasPs = process.platform === 'win32';
const opts = { skip: !hasPs && 'Windows PowerShell is needed' };

function run(args) {
  const out = execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT, ...args], { encoding: 'utf8', timeout: 60000 });
  return JSON.parse(out.trim().split(/\r?\n/).pop());
}
function pemFile(pem, dirName = 'fcm inst ключ կլուբ') {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-ik-')), dirName);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'publicKey.pem');
  fs.writeFileSync(file, pem);
  return file;
}
const check = (key, pem, extra = []) => run(['-Action', 'CheckKey', '-Key', key, '-PublicKeyFile', pem, ...extra]);

test('a good key is accepted and described (path with spaces and Armenian letters)', opts, () => {
  const r = check(vectors.key, pemFile(vectors.publicKeyPem));
  assert.equal(r.ok, true);
  assert.equal(r.club, 'Pyunik');
  assert.equal(r.type, 'lifetime');
  assert.equal(r.validUntil, null);
  assert.equal(r.maxPcs, null);
  assert.equal(r.features, '*');
  assert.equal(r.id, 'lic-1');
});

test('a key pasted with spaces, line breaks and a zero-width character gives the same result', opts, () => {
  const pem = pemFile(vectors.publicKeyPem);
  const k = vectors.key;
  const messy = `  \r\n${k.slice(0, 40)}\r\n${k.slice(40, 80)}​${k.slice(80)}\n `;
  assert.equal(check(messy, pem).ok, true);
});

test('a changed payload or signature letter is BAD_SIGNATURE; junk and empty are BAD_FORMAT / EMPTY', opts, () => {
  const pem = pemFile(vectors.publicKeyPem);
  const [h, p, s] = vectors.key.split('.');
  const flip = (c) => (c === 'A' ? 'B' : 'A');
  const edited = `${h}.${p.slice(0, 10)}${flip(p[10])}${p.slice(11)}.${s}`;
  const expected = readKey(edited, vectors.publicKeyPem);
  assert.equal(expected.ok, false);
  assert.equal(check(edited, pem).error, expected.error); // whatever the app says (format or signature), never ok
  assert.equal(check(`${h}.${p}.${s.slice(0, 5)}${flip(s[5])}${s.slice(6)}`, pem).error, 'BAD_SIGNATURE');
  assert.equal(check('FCL1.x', pem).error, 'BAD_FORMAT');
  assert.equal(check('hello', pem).error, 'BAD_FORMAT');
  assert.equal(check('   ', pem).error, 'EMPTY');
});

test('a key of another signer is BAD_SIGNATURE', opts, () => {
  const other = createSigner();
  assert.equal(check(other.makeKey(keyPayload()), pemFile(vectors.publicKeyPem)).error, 'BAD_SIGNATURE');
});

test('a term key: ok on its last day, EXPIRED the day after', opts, () => {
  const s = createSigner();
  const pem = pemFile(s.publicKeyPem);
  const key = s.makeKey(keyPayload({ type: 'term', validUntil: '2027-01-31', maxPcs: 3, maxStudents: 300, features: ['schedule'] }));
  const a = check(key, pem, ['-Today', '2027-01-31']);
  assert.deepEqual([a.ok, a.validUntil, a.maxPcs, a.maxStudents, a.features], [true, '2027-01-31', 3, 300, ['schedule']]);
  assert.deepEqual(check(key, pem, ['-Today', '2027-02-01']), { ok: false, error: 'EXPIRED' });
});

test('an Armenian club name comes out intact', opts, () => {
  const s = createSigner();
  const r = check(s.makeKey(keyPayload({ club: 'Ֆուտբոլային ակումբ' })), pemFile(s.publicKeyPem));
  assert.equal(r.club, 'Ֆուտբոլային ակումբ');
});

test('the script and the app agree on 20 random keys, good and bad', opts, () => {
  const s = createSigner();
  const pem = pemFile(s.publicKeyPem);
  for (let i = 0; i < 20; i++) {
    let key = s.makeKey(keyPayload({ id: `lic-${i}`, club: `Club ${i}` }));
    if (i % 2) key = key.slice(0, -4) + (key.endsWith('AAAA') ? 'BBBB' : 'AAAA');
    const app = readKey(key, s.publicKeyPem);
    const ps = check(key, pem);
    assert.equal(ps.ok, app.ok, `key ${i}`);
    if (!app.ok) assert.equal(ps.error, app.error, `key ${i}`);
  }
});
