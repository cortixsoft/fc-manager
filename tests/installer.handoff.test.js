// What the installer leaves for the app: licence.pending (the pasted key) and install-hint.json (role + found Main PC),
// written power-safely into the app's userData folder, and nothing at all over an existing install.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const { createLicenceStore } = require('../electron/licence/store');
const vectors = require('./fixtures/licence-vectors.json');

const SCRIPT = path.join(__dirname, '..', 'installer', 'fcm-installer.ps1');
const opts = { skip: process.platform !== 'win32' && 'Windows PowerShell is needed' };

function run(args) {
  const out = execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT, ...args], { encoding: 'utf8', timeout: 60000 });
  return JSON.parse(out.trim().split(/\r?\n/).pop());
}
const userData = (name = 'FC Manager данные կլուբ') => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-ho-')), name);
const handoff = (dir, extra) => run(['-Action', 'WriteHandoff', '-UserData', dir, ...extra]);
const names = (dir) => fs.readdirSync(dir).sort();

test('main PC with a key: both files, key cleaned, no temp file left, and the app reads the key back', opts, () => {
  const dir = userData();
  const messy = `  ${vectors.key.slice(0, 50)}\r\n${vectors.key.slice(50)}\n `;
  assert.deepEqual(handoff(dir, ['-Role', 'main', '-Key', messy]), { ok: true });
  assert.deepEqual(names(dir), ['install-hint.json', 'licence.pending']);
  assert.equal(createLicenceStore({ dir }).readPending(), vectors.key);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'install-hint.json'), 'utf8')), { v: 1, role: 'main', hostAddress: '', hostPort: 47800 });
});

test('secondary PC: only the hint, with the Main PC address and port', opts, () => {
  const dir = userData();
  assert.deepEqual(handoff(dir, ['-Role', 'secondary', '-HostAddress', '192.168.1.20', '-HostPort', '47801']), { ok: true });
  assert.deepEqual(names(dir), ['install-hint.json']);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'install-hint.json'), 'utf8')), { v: 1, role: 'secondary', hostAddress: '192.168.1.20', hostPort: 47801 });
});

test('the key file is plain UTF-8 without a byte order mark', opts, () => {
  const dir = userData();
  handoff(dir, ['-Role', 'main', '-Key', vectors.key]);
  const bytes = fs.readFileSync(path.join(dir, 'licence.pending'));
  assert.notDeepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  assert.equal(bytes.toString('utf8'), vectors.key);
});

test('over an existing install (config.json or licence.activation.json) nothing is written or changed', opts, () => {
  for (const existing of ['config.json', 'licence.activation.json']) {
    const dir = userData();
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, existing), '{"keep":true}');
    assert.deepEqual(handoff(dir, ['-Role', 'main', '-Key', vectors.key]), { ok: true, skipped: 'EXISTING_INSTALL' });
    assert.deepEqual(names(dir), [existing]);
    assert.equal(fs.readFileSync(path.join(dir, existing), 'utf8'), '{"keep":true}');
  }
});

test('a second run replaces the earlier hint and key (a retry of the installer)', opts, () => {
  const dir = userData();
  handoff(dir, ['-Role', 'main', '-Key', vectors.key]);
  handoff(dir, ['-Role', 'secondary', '-HostAddress', '10.0.0.5']);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'install-hint.json'), 'utf8')).role, 'secondary');
  assert.ok(!names(dir).some((n) => n.endsWith('.tmp')));
});

test('bad input gives ok:false, not a crash: unknown role, secondary without an address, odd port', opts, () => {
  assert.equal(handoff(userData(), ['-Role', 'boss']).ok, false);
  assert.equal(handoff(userData(), ['-Role', 'secondary']).ok, false);
  assert.equal(handoff(userData(), ['-Role', 'secondary', '-HostAddress', '1.2.3.4', '-HostPort', '70000']).ok, false);
  assert.equal(handoff(userData(), ['-Role', 'secondary', '-HostAddress', 'a b<c>']).ok, false);
});
