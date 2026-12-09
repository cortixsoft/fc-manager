// The installer finds the Main PC like the app does (UDP FCMANAGER_DISCOVER -> JSON {app:'FCManager', port, ...}) and
// can check one by name or IP (GET /ping must say app == 'FCManager'). Fake hosts on loopback stand in for real PCs.
const test = require('node:test');
const assert = require('node:assert/strict');
const dgram = require('dgram');
const http = require('http');
const path = require('path');
const { execFile } = require('child_process');
const execFileP = require('util').promisify(execFile);

const SCRIPT = path.join(__dirname, '..', 'installer', 'fcm-installer.ps1');
const opts = { skip: process.platform !== 'win32' && 'Windows PowerShell is needed' };

async function run(args) {
  // async: the fake hosts live in this process, so its event loop must stay free while PowerShell runs
  const { stdout } = await execFileP('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT, ...args], { encoding: 'utf8', timeout: 60000 });
  return JSON.parse(stdout.trim().split(/\r?\n/).pop());
}

const freePort = () => new Promise((resolve) => {
  const s = http.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
});

// A fake Main PC: answers the UDP ping on `udpPort` at `address` and GET /ping on `httpPort`.
async function fakeHost(t, { address = '127.0.0.1', udpPort, httpPort, name = 'MAIN-PC', reply }) {
  const udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  udp.on('message', (buf, rinfo) => {
    if (buf.toString() !== 'FCMANAGER_DISCOVER') return;
    udp.send(Buffer.from(reply ?? JSON.stringify({ app: 'FCManager', port: httpPort, host: name, hostId: `id-${name}` })), rinfo.port, rinfo.address);
  });
  await new Promise((r) => udp.bind(udpPort, address, r));
  const web = http.createServer((req, res) => {
    res.setHeader('content-type', 'application/json');
    res.end(req.url === '/ping' ? JSON.stringify({ app: 'FCManager', host: name, hostId: `id-${name}`, port: httpPort }) : '{}');
  });
  await new Promise((r) => web.listen(httpPort, address, r));
  t.after(() => { try { udp.close(); } catch { /* closed */ } web.close(); web.closeAllConnections?.(); });
}

const find = (udpPort, to = '127.0.0.1') => run(['-Action', 'FindMain', '-DiscoveryPort', String(udpPort), '-BroadcastTo', to, '-TimeoutMs', '1200']);

test('FindMain lists a host that answers the ping, with the address it answered from', opts, async (t) => {
  const udpPort = await freePort();
  const httpPort = await freePort();
  await fakeHost(t, { udpPort, httpPort });
  const r = await find(udpPort);
  assert.deepEqual(r.hosts.map((h) => [h.address, h.port, h.host, h.hostId]), [['127.0.0.1', httpPort, 'MAIN-PC', 'id-MAIN-PC']]);
});

test('FindMain lists two hosts (never picks one silently)', opts, async (t) => {
  const udpPort = await freePort();
  await fakeHost(t, { address: '127.0.0.1', udpPort, httpPort: await freePort(), name: 'A' });
  await fakeHost(t, { address: '127.0.0.2', udpPort, httpPort: await freePort(), name: 'B' });
  const r = await find(udpPort, '127.0.0.1,127.0.0.2');
  assert.deepEqual(r.hosts.map((h) => h.host).sort(), ['A', 'B']);
});

test('FindMain with nobody answering gives an empty list, and garbage or foreign answers are ignored', opts, async (t) => {
  const udpPort = await freePort();
  assert.deepEqual(await find(udpPort), { hosts: [] });
  const p2 = await freePort();
  await fakeHost(t, { udpPort: p2, httpPort: await freePort(), reply: 'not json at all' });
  assert.deepEqual(await find(p2), { hosts: [] });
  const p3 = await freePort();
  await fakeHost(t, { udpPort: p3, httpPort: await freePort(), reply: JSON.stringify({ app: 'SomethingElse', port: 80 }) });
  assert.deepEqual(await find(p3), { hosts: [] });
});

test('CheckMain accepts an FC Manager host by IP', opts, async (t) => {
  const httpPort = await freePort();
  await fakeHost(t, { udpPort: await freePort(), httpPort, name: 'OFFICE' });
  const r = await run(['-Action', 'CheckMain', '-HostName', '127.0.0.1', '-Port', String(httpPort)]);
  assert.deepEqual([r.ok, r.address, r.port, r.host], [true, '127.0.0.1', httpPort, 'OFFICE']);
});

test('CheckMain accepts a computer name that resolves (localhost) and returns the address it used', opts, async (t) => {
  const httpPort = await freePort();
  await fakeHost(t, { udpPort: await freePort(), httpPort });
  const r = await run(['-Action', 'CheckMain', '-HostName', 'localhost', '-Port', String(httpPort)]);
  assert.equal(r.ok, true);
  assert.equal(r.port, httpPort);
});

test('CheckMain refuses a web server that is not FC Manager, and a closed port', opts, async (t) => {
  const port = await freePort();
  const web = http.createServer((q, s) => { s.setHeader('content-type', 'application/json'); s.end('{"app":"x"}'); });
  await new Promise((r) => web.listen(port, '127.0.0.1', r));
  t.after(() => { web.close(); web.closeAllConnections?.(); });
  assert.deepEqual(await run(['-Action', 'CheckMain', '-HostName', '127.0.0.1', '-Port', String(port)]), { ok: false, error: 'NOT_FCMANAGER' });
  assert.deepEqual(await run(['-Action', 'CheckMain', '-HostName', '127.0.0.1', '-Port', String(await freePort())]), { ok: false, error: 'UNREACHABLE' });
});

test('CheckMain refuses an empty or odd host text without crashing', opts, async () => {
  for (const h of ['', '   ', 'a b c', 'http://x/y']) {
    const r = await run(['-Action', 'CheckMain', '-HostName', h]);
    assert.equal(r.ok, false);
    assert.ok(['UNREACHABLE', 'NOT_FCMANAGER'].includes(r.error), h);
  }
});
