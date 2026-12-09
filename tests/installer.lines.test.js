// The NSIS pages talk to the script through files, not the console: the key goes in as a UTF-16 file (-KeyFile), the
// answer comes back as a UTF-16 file (-OutFile) in a simple line format (-Lines) that NSIS can split on "|".
// (Console text would lose Armenian letters, and a pasted key can hold spaces, quotes and new lines.)
const test = require('node:test');
const assert = require('node:assert/strict');
const dgram = require('dgram');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const execFileP = require('util').promisify(execFile);

const { createSigner, keyPayload } = require('./helpers/licenceKeys');
const vectors = require('./fixtures/licence-vectors.json');

const SCRIPT = path.join(__dirname, '..', 'installer', 'fcm-installer.ps1');
const opts = { skip: process.platform !== 'win32' && 'Windows PowerShell is needed' };
const work = () => fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-ln-'));
const utf16 = (file, text) => fs.writeFileSync(file, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, 'utf16le')]));
const readOut = (file) => {
  const b = fs.readFileSync(file);
  assert.deepEqual([...b.subarray(0, 2)], [0xff, 0xfe], 'UTF-16LE with a byte order mark');
  return b.subarray(2).toString('utf16le');
};

async function lines(args) {
  const out = path.join(work(), 'out.txt');
  const { stdout } = await execFileP('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT, ...args, '-Lines', '-OutFile', out], { encoding: 'utf8', timeout: 60000 });
  assert.equal(stdout.trim(), '', 'nothing on the console when -OutFile is used');
  return readOut(out).split(/\r?\n/).filter(Boolean);
}
function pemFile(pem) {
  const f = path.join(work(), 'publicKey.pem');
  fs.writeFileSync(f, pem);
  return f;
}
function keyFile(text) {
  const f = path.join(work(), 'key.txt');
  utf16(f, text);
  return f;
}

test('CheckKey: key from a UTF-16 file with spaces and line breaks, answer as one OK line', opts, async () => {
  const messy = `  ${vectors.key.slice(0, 60)}\r\n${vectors.key.slice(60)}  \r\n`;
  assert.deepEqual(await lines(['-Action', 'CheckKey', '-KeyFile', keyFile(messy), '-PublicKeyFile', pemFile(vectors.publicKeyPem)]),
    ['OK|Pyunik|lifetime||*']);
});

test('CheckKey: an Armenian club name and a term date survive the file round trip; features are listed', opts, async () => {
  const s = createSigner();
  const key = s.makeKey(keyPayload({ club: 'Ֆուտբոլային ակումբ', type: 'term', validUntil: '2027-12-09', features: ['schedule'] }));
  assert.deepEqual(await lines(['-Action', 'CheckKey', '-KeyFile', keyFile(key), '-PublicKeyFile', pemFile(s.publicKeyPem), '-Today', '2026-12-09']),
    ['OK|Ֆուտբոլային ակումբ|term|2027-12-09|schedule']);
});

test('CheckKey: errors are ERROR|code, including an empty key file', opts, async () => {
  const pem = pemFile(vectors.publicKeyPem);
  const [h, p, sg] = vectors.key.split('.');
  assert.deepEqual(await lines(['-Action', 'CheckKey', '-KeyFile', keyFile(`${h}.${p}.${sg.slice(0, 5)}${sg[5] === 'A' ? 'B' : 'A'}${sg.slice(6)}`), '-PublicKeyFile', pem]), ['ERROR|BAD_SIGNATURE']);
  assert.deepEqual(await lines(['-Action', 'CheckKey', '-KeyFile', keyFile('hello'), '-PublicKeyFile', pem]), ['ERROR|BAD_FORMAT']);
  assert.deepEqual(await lines(['-Action', 'CheckKey', '-KeyFile', keyFile('  \r\n'), '-PublicKeyFile', pem]), ['ERROR|EMPTY']);
  assert.deepEqual(await lines(['-Action', 'CheckKey', '-KeyFile', path.join(work(), 'missing.txt'), '-PublicKeyFile', pem]), ['ERROR|EMPTY']);
});

test('FindMain and CheckMain in line format', opts, async (t) => {
  const freePort = () => new Promise((r) => { const s = http.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  const udpPort = await freePort();
  const httpPort = await freePort();
  const udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  udp.on('message', (b, r) => udp.send(Buffer.from(JSON.stringify({ app: 'FCManager', port: httpPort, host: 'ԳԼԽ-PC', hostId: 'h1' })), r.port, r.address));
  await new Promise((r) => udp.bind(udpPort, '127.0.0.1', r));
  const web = http.createServer((q, s) => { s.setHeader('content-type', 'application/json'); s.end(JSON.stringify({ app: 'FCManager', host: 'ԳԼԽ-PC', hostId: 'h1', port: httpPort })); });
  await new Promise((r) => web.listen(httpPort, '127.0.0.1', r));
  t.after(() => { udp.close(); web.close(); web.closeAllConnections?.(); });
  assert.deepEqual(await lines(['-Action', 'FindMain', '-DiscoveryPort', String(udpPort), '-BroadcastTo', '127.0.0.1', '-TimeoutMs', '1200']), [`HOST|127.0.0.1|${httpPort}|ԳԼԽ-PC`]);
  assert.deepEqual(await lines(['-Action', 'CheckMain', '-HostName', '127.0.0.1', '-Port', String(httpPort)]), [`HOST|127.0.0.1|${httpPort}|ԳԼԽ-PC`]);
  assert.deepEqual(await lines(['-Action', 'CheckMain', '-HostName', '127.0.0.1', '-Port', String(await freePort())]), ['ERROR|UNREACHABLE']);
  assert.deepEqual(await lines(['-Action', 'FindMain', '-DiscoveryPort', String(await freePort()), '-BroadcastTo', '127.0.0.1', '-TimeoutMs', '800']), []);
});

test('WriteHandoff with the key from a file: OK, SKIPPED over an existing install, ERROR|code for bad input', opts, async () => {
  const dir = path.join(work(), 'FC Manager');
  assert.deepEqual(await lines(['-Action', 'WriteHandoff', '-UserData', dir, '-Role', 'main', '-KeyFile', keyFile(vectors.key)]), ['OK']);
  assert.equal(fs.readFileSync(path.join(dir, 'licence.pending'), 'utf8'), vectors.key);
  fs.writeFileSync(path.join(dir, 'config.json'), '{}');
  assert.deepEqual(await lines(['-Action', 'WriteHandoff', '-UserData', dir, '-Role', 'main']), ['SKIPPED']);
  assert.deepEqual(await lines(['-Action', 'WriteHandoff', '-UserData', path.join(work(), 'x'), '-Role', 'boss']), ['ERROR|BAD_ROLE']);
});
