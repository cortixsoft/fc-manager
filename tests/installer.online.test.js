// The installer's key check also asks the licence server (when -ServerUrl is given): a revoked or deleted key is refused,
// a server that cannot be reached does not block the install (the key still has to pass its signature check).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const execFileP = require('util').promisify(execFile);
const vectors = require('./fixtures/licence-vectors.json');

const SCRIPT = path.join(__dirname, '..', 'installer', 'fcm-installer.ps1');
const opts = { skip: process.platform !== 'win32' && 'Windows PowerShell is needed' };

const pem = () => { const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-on-')), 'publicKey.pem'); fs.writeFileSync(f, vectors.publicKeyPem); return f; };
async function check(url) {
  const { stdout } = await execFileP('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT, '-Action', 'CheckKey', '-Key', vectors.key, '-PublicKeyFile', pem(), '-ServerUrl', url], { encoding: 'utf8', timeout: 60000 });
  return JSON.parse(stdout.trim().split(/\r?\n/).pop());
}
async function server(t, status, body) {
  const seen = [];
  const s = http.createServer((q, r) => {
    let b = '';
    q.on('data', (d) => { b += d; });
    q.on('end', () => { seen.push({ method: q.method, url: q.url, body: b }); r.statusCode = status; r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(body)); });
  });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  t.after(() => { s.close(); s.closeAllConnections?.(); });
  return { url: `http://127.0.0.1:${s.address().port}`, seen };
}

test('server says ok: the key is accepted and the key text was sent to /v1/licence/status', opts, async (t) => {
  const s = await server(t, 200, { ok: true });
  const r = await check(s.url);
  assert.equal(r.ok, true);
  assert.equal(r.club, 'Pyunik');
  assert.equal(s.seen[0].method, 'POST');
  assert.equal(s.seen[0].url, '/v1/licence/status');
  assert.equal(JSON.parse(s.seen[0].body).key, vectors.key);
});

test('server says REVOKED (403) or UNKNOWN_KEY (404): the key is refused with that code', opts, async (t) => {
  assert.deepEqual(await check((await server(t, 403, { error: 'REVOKED' })).url), { ok: false, error: 'REVOKED' });
  assert.deepEqual(await check((await server(t, 404, { error: 'UNKNOWN_KEY' })).url), { ok: false, error: 'UNKNOWN_KEY' });
});

test('server unreachable or failing (500): the key is accepted on its signature alone', opts, async (t) => {
  assert.equal((await check('http://127.0.0.1:1')).ok, true);
  assert.equal((await check((await server(t, 500, { error: 'X' })).url)).ok, true);
});

test('a bad signature never reaches the server', opts, async (t) => {
  const s = await server(t, 200, { ok: true });
  const bad = vectors.key.slice(0, -4) + 'AAAA';
  const { stdout } = await execFileP('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT, '-Action', 'CheckKey', '-Key', bad, '-PublicKeyFile', pem(), '-ServerUrl', s.url], { encoding: 'utf8', timeout: 60000 });
  assert.equal(JSON.parse(stdout.trim()).error, 'BAD_SIGNATURE');
  assert.equal(s.seen.length, 0);
});

test('a 403 / 404 that is not the licence server\'s own answer (proxy or captive portal) does not refuse the key', opts, async (t) => {
  const page = async (status, type, text) => {
    const s = http.createServer((q, r) => { q.resume(); q.on('end', () => { r.statusCode = status; r.setHeader('content-type', type); r.end(text); }); });
    await new Promise((r) => s.listen(0, '127.0.0.1', r));
    t.after(() => { s.close(); s.closeAllConnections?.(); });
    return `http://127.0.0.1:${s.address().port}`;
  };
  assert.equal((await check(await page(403, 'text/html', '<html>REVOKED by the proxy</html>'))).ok, true);
  assert.equal((await check(await page(404, 'text/html', ''))).ok, true);
  assert.equal((await check(await page(403, 'application/json', '{"error":"FORBIDDEN"}'))).ok, true);
  assert.equal((await check(await page(404, 'application/json', '{"message":"Route not found","error":"Not Found"}'))).ok, true);
  assert.equal((await check(await page(404, 'application/json', '{"error":"REVOKED"}'))).ok, true);
});
