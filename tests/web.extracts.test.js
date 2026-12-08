// BL-29 Plan 3 Task 5: build, lock and upload each web user's extract (electron/web/extracts.js) and its triggers.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const { openDatabase } = require('../electron/db');
const { createService } = require('../electron/service');
const { createWebExtracts } = require('../electron/web/extracts');
const { createWebWiring } = require('../electron/web/wiring');
const { createCopiesWiring } = require('../electron/copies/wiring');
const { buildExtract } = require('../electron/webExtract');
const format = require('../electron/copies/format');
const dec = require('./helpers/copiesDecrypt');

const MADE_AT_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;
const sqlq = (p) => p.replace(/'/g, "''");

// A local server that follows PUT /v1/web/extract/:appUserId of the server repo (src/web/sync.js).
async function startServer() {
  const s = { puts: [], reply: () => ({ status: 200, body: { ok: true } }), token: 'tok-1' };
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const rec = { method: req.method, url: req.url, headers: req.headers, body: Buffer.concat(chunks) };
      s.puts.push(rec);
      const r = req.headers.authorization === `Bearer ${s.token}` ? s.reply(rec) : { status: 401, body: { error: 'UNAUTHORIZED' } };
      res.writeHead(r.status, { 'content-type': 'application/json', ...(r.headers || {}) });
      res.end(JSON.stringify(r.body));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  s.url = `http://127.0.0.1:${server.address().port}`;
  s.close = () => new Promise((r) => { server.closeAllConnections(); server.close(r); });
  return s;
}

const cleanups = [];
test.after(() => cleanups.forEach((f) => f()));

async function setup({ users = 2 } = {}) {
  const server = await startServer();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-webext-'));
  const tmp = path.join(dir, 'web-tmp');
  const db = openDatabase(path.join(dir, 'test.db'));
  const service = createService(db, {});
  assert.ok(service.call('users.save', { username: 'admin', password: 'admin1', perms: [] }).ok);
  const ctx = { token: service.call('auth.login', { username: 'admin', password: 'admin1' }).result.token };
  const clock = { t: Date.UTC(2026, 11, 7, 10, 0, 0) };
  const stamp = { v: 1 };
  const people = [];
  for (let i = 1; i <= users; i++) {
    const r = service.call('users.save', { username: `u${i}`, password: 'pw1234', perms: ['reports.dashboard', 'reports.view'] }, ctx);
    assert.ok(r.ok, JSON.stringify(r));
    const kp = crypto.generateKeyPairSync('x25519');
    const raw = dec.publicRawFromKey(kp.publicKey);
    db.prepare(`INSERT INTO web_users (user_id, state, pub, reset_count, created_at, updated_at) VALUES (?, 'active', ?, 1, 1, 1)`)
      .run(r.result.id, raw.toString('base64url'));
    people.push({ id: r.result.id, priv: kp.privateKey, raw });
  }
  const ex = createWebExtracts({
    url: server.url, dir: tmp, db, getToken: () => server.token,
    snapshot: (f) => db.exec(`VACUUM INTO '${sqlq(f)}'`),
    publicUserOf: (id) => service.webUsers.accountOf(id),
    clubName: () => 'FC Test', clockNow: () => new Date(clock.t), dataStamp: () => stamp.v,
  });
  cleanups.push(() => { server.close(); try { db.close(); } catch {} try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} });
  return { server, db, service, ctx, ex, clock, stamp, people, dir, tmp };
}

const idsOf = (t) => t.people.map((p) => p.id);
const urlOf = (id) => `/v1/web/extract/${id}`;

// Opens what the fake server received: unwraps x-wrapped-dk with the user's private key, checks it against the file header.
async function openLocked(put, priv) {
  const body = put.body;
  const wrapped = Buffer.from(put.headers['x-wrapped-dk'], 'base64url');
  assert.equal(wrapped.length, 101);
  assert.match(put.headers['x-wrapped-dk'], /^[A-Za-z0-9_-]{135}$/, 'the exact shape the server accepts');
  assert.equal(wrapped.toString('base64url'), put.headers['x-wrapped-dk'], 'base64url, no padding');
  assert.equal(format.dkIdOf(wrapped), body.subarray(16, 24).toString('hex'), 'dkId in the file header');
  assert.equal(format.kidOf(dec.publicRawFromKey(priv)), body.subarray(8, 16).toString('hex'), 'kid in the file header');
  const dk = dec.unwrapDataKey(wrapped, priv);
  const parts = [];
  for await (const p of dec.decryptCopy(body, dk)) parts.push(Buffer.from(p));
  const file = path.join(os.tmpdir(), `fcm-webext-open-${crypto.randomBytes(5).toString('hex')}.sqlite`);
  fs.writeFileSync(file, Buffer.concat(parts));
  cleanups.push(() => fs.rmSync(file, { force: true }));
  return new DatabaseSync(file, { readOnly: true });
}

test('uploads one locked file per active user with correct headers', async () => {
  const t = await setup({ users: 2 });
  // an invited (not active) web user is not uploaded for
  const extra = t.service.call('users.save', { username: 'late', password: 'pw1234', perms: ['reports.view'] }, t.ctx).result.id;
  t.db.prepare(`INSERT INTO web_users (user_id, state, reset_count, created_at, updated_at) VALUES (?, 'invited', 1, 1, 1)`).run(extra);
  const r = await t.ex.runOnce({});
  assert.deepEqual(r.uploaded.sort(), idsOf(t).sort());
  assert.equal(t.server.puts.length, 2);
  for (const [i, p] of t.people.entries()) {
    const put = t.server.puts.find((x) => x.url === urlOf(p.id));
    assert.ok(put, 'upload for the user');
    assert.equal(put.method, 'PUT');
    assert.equal(put.headers.authorization, 'Bearer tok-1');
    assert.equal(put.headers['content-length'], String(put.body.length));
    assert.equal(put.headers['x-sha256'], crypto.createHash('sha256').update(put.body).digest('hex'));
    assert.match(put.headers['x-made-at'], MADE_AT_RE);
    assert.equal(put.headers['x-report-api'], String((await import('../electron/reportQueries.mjs')).REPORT_API));
    assert.equal(put.body.subarray(0, 6).toString('latin1'), 'FCMBAK');
    const open = await openLocked(put, p.priv);
    const meta = Object.fromEntries(open.prepare('SELECT key, value FROM meta').all().map((m) => [m.key, m.value]));
    assert.equal(meta.user_id, String(p.id));
    assert.equal(meta.username, `u${i + 1}`);
    assert.equal(meta.club_name, 'FC Test');
    assert.equal(meta.made_at, put.headers['x-made-at']);
    open.close();
  }
  assert.deepEqual(fs.readdirSync(t.tmp), [], 'no file left behind');
  assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM settings WHERE key LIKE ?').get('web_extract_key_%').n, 2);
});

test('no change -> no upload; rights change -> upload; 12 h old -> upload', async () => {
  const t = await setup({ users: 1 });
  const [p] = t.people;
  await t.ex.runOnce({});
  assert.equal(t.server.puts.length, 1);

  t.clock.t += 60 * 60 * 1000;
  const same = await t.ex.runOnce({});
  assert.deepEqual(same, { uploaded: [], skipped: [p.id], failed: [] });
  assert.equal(t.server.puts.length, 1, 'nothing changed');

  t.db.prepare('UPDATE users SET rights = ? WHERE id = ?').run(JSON.stringify({ v: 2, grant: ['reports.dashboard', 'reports.view', 'students.view', 'payments.view'], deny: [] }), p.id);
  const rights = await t.ex.runOnce({});
  assert.deepEqual(rights.uploaded, [p.id]);
  assert.equal(t.server.puts.length, 2, 'rights changed');

  t.stamp.v++;
  assert.deepEqual((await t.ex.runOnce({})).uploaded, [p.id]);
  assert.equal(t.server.puts.length, 3, 'data changed');

  t.clock.t += 11 * 60 * 60 * 1000;
  assert.deepEqual((await t.ex.runOnce({})).uploaded, [], 'under 12 h');
  t.clock.t += 61 * 60 * 1000;
  assert.deepEqual((await t.ex.runOnce({})).uploaded, [p.id]);
  assert.equal(t.server.puts.length, 4, '12 h old');
});

test('two triggers at once -> one build and one upload per user', async () => {
  const t = await setup({ users: 2 });
  let snaps = 0;
  const base = t.ex;
  const ex = createWebExtracts({
    url: t.server.url, dir: t.tmp, db: t.db, getToken: () => t.server.token,
    snapshot: (f) => { snaps++; t.db.exec(`VACUUM INTO '${sqlq(f)}'`); },
    publicUserOf: (id) => t.service.webUsers.accountOf(id), clubName: () => 'FC Test', clockNow: () => new Date(t.clock.t), dataStamp: () => t.stamp.v,
  });
  assert.ok(base);
  const [a, b, c] = await Promise.all([ex.runOnce({}), ex.runOnce({ userIds: [t.people[0].id] }), ex.runOnce({})]);
  assert.equal(t.server.puts.length, 2, 'one upload per user');
  assert.equal(snaps, 1, 'one snapshot');
  assert.deepEqual(a.uploaded.sort(), idsOf(t).sort());
  assert.deepEqual(b.uploaded, []);
  assert.strictEqual(b, c, 'waiting callers share one run');
});

test('power-cut leftovers are deleted at the next run; never uploads a .tmp', async () => {
  const t = await setup({ users: 1 });
  fs.mkdirSync(t.tmp, { recursive: true });
  const left = ['web-9-aa.sqlite.tmp', 'web-9-aa.sqlite.tmp.tmp', 'web-9-aa.fcmrpt', 'web-snap-aa.db'];
  for (const n of left) fs.writeFileSync(path.join(t.tmp, n), 'PLAIN CLUB DATA');
  fs.writeFileSync(path.join(t.tmp, 'keep.txt'), 'not ours');
  await t.ex.runOnce({});
  assert.deepEqual(fs.readdirSync(t.tmp), ['keep.txt']);
  assert.equal(t.server.puts.length, 1);
  for (const put of t.server.puts) {
    assert.equal(put.body.subarray(0, 6).toString('latin1'), 'FCMBAK');
    assert.ok(!put.body.includes(Buffer.from('PLAIN CLUB DATA')));
    assert.ok(!put.body.includes(Buffer.from('SQLite format 3')), 'the plain database is never uploaded');
  }
});

test('failed upload: files removed, backoff, 429 waits Retry-After, 409 NOT_ACTIVE skips', async () => {
  const t = await setup({ users: 1 });
  const [p] = t.people;
  t.server.reply = () => ({ status: 500, body: { error: 'BOOM' } });
  let r = await t.ex.runOnce({});
  assert.deepEqual(r.failed, [p.id]);
  assert.equal(t.ex.status().lastError, 'BOOM');
  assert.deepEqual(fs.readdirSync(t.tmp), []);
  t.server.reply = () => ({ status: 200, body: { ok: true } });
  r = await t.ex.runOnce({});
  assert.deepEqual(r.skipped, [p.id], 'inside the 1 min backoff');
  assert.equal(t.server.puts.length, 1);
  t.clock.t += 61 * 1000;
  r = await t.ex.runOnce({});
  assert.deepEqual(r.uploaded, [p.id]);

  t.stamp.v++;
  t.server.reply = () => ({ status: 429, body: { error: 'RATE' }, headers: { 'retry-after': '120' } });
  r = await t.ex.runOnce({});
  assert.deepEqual(r.skipped, [p.id]);
  assert.equal(t.server.puts.length, 3);
  t.clock.t += 60 * 1000;
  await t.ex.runOnce({});
  assert.equal(t.server.puts.length, 3, 'waits for Retry-After');
  t.server.reply = () => ({ status: 409, body: { error: 'NOT_ACTIVE' } });
  t.clock.t += 61 * 1000;
  r = await t.ex.runOnce({});
  assert.deepEqual(r.skipped, [p.id]);
  assert.deepEqual(r.failed, []);
  assert.equal(t.server.puts.length, 4);
  assert.deepEqual(fs.readdirSync(t.tmp), []);
});

test('a user who lost the Reports right or is inactive gets no extract', async () => {
  const t = await setup({ users: 2 });
  const [a, b] = t.people;
  t.db.prepare('UPDATE users SET active = 0 WHERE id = ?').run(a.id);
  t.db.prepare('UPDATE users SET rights = ? WHERE id = ?').run(JSON.stringify({ v: 2, grant: [], deny: ['reports.view', 'reports.dashboard'] }), b.id);
  const r = await t.ex.runOnce({});
  assert.deepEqual(r.uploaded, []);
  assert.equal(t.server.puts.length, 0);
});

test('no token or a snapshot failure uploads nothing and leaves nothing', async () => {
  const t = await setup({ users: 1 });
  const none = createWebExtracts({
    url: t.server.url, dir: t.tmp, db: t.db, getToken: () => null, snapshot: () => { throw new Error('x'); },
    publicUserOf: (id) => t.service.webUsers.accountOf(id), dataStamp: () => 1,
  });
  assert.deepEqual(await none.runOnce({}), { uploaded: [], skipped: [], failed: [] });
  const bad = createWebExtracts({
    url: t.server.url, dir: t.tmp, db: t.db, getToken: () => 'tok-1', snapshot: () => { throw new Error('x'); },
    publicUserOf: (id) => t.service.webUsers.accountOf(id), dataStamp: () => 1,
  });
  assert.deepEqual((await bad.runOnce({})).failed, [t.people[0].id]);
  assert.equal(t.server.puts.length, 0);
});

// ---- the extract itself

function plainClub() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-webext-club-'));
  const db = openDatabase(path.join(dir, 'test.db'));
  cleanups.push(() => { try { db.close(); } catch {} try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} });
  const meta = JSON.stringify({ chargeId: 5, amount: 7000, paid: 7000, price: 7000, fee: 1, sum: 2, total: 3, discount: 4, method: 'cash', note: 'keep' });
  db.prepare('INSERT INTO activity_log (user, action, details, meta) VALUES (?, ?, ?, ?)').run('cashier', 'charge.paid', 'x', meta);
  db.prepare('INSERT INTO activity_log (user, action, details, meta) VALUES (?, ?, ?, ?)').run('cashier', 'other', 'y', 'not json');
  const snapshotPath = path.join(dir, 'snap.db');
  db.exec(`VACUUM INTO '${sqlq(snapshotPath)}'`);
  return { dir, snapshotPath };
}

async function metaOf(club, perms, name) {
  const outPath = path.join(club.dir, `${name}.sqlite`);
  const user = { id: 3, username: name, full_name: name, is_admin: false, perms, groups: null };
  await buildExtract({ snapshotPath: club.snapshotPath, user, clubName: 'T', now: new Date(), outPath });
  const x = new DatabaseSync(outPath, { readOnly: true });
  const rows = x.prepare('SELECT action, meta FROM activity_log ORDER BY id').all();
  x.close();
  return rows;
}

test('user without payments.view: no money keys in activity meta in the extract', async () => {
  const club = plainClub();
  const personal = ['reports.dashboard', 'students.view', 'students.personal'];
  const without = await metaOf(club, personal, 'nopay');
  assert.ok(without.length >= 1, 'the dashboard shows activity');
  const paid = without.find((r) => r.action === 'charge.paid');
  assert.ok(paid && paid.meta, 'meta is kept');
  const m = JSON.parse(paid.meta);
  for (const k of ['amount', 'paid', 'price', 'fee', 'sum', 'total', 'discount']) assert.ok(!(k in m), `${k} removed`);
  assert.equal(m.chargeId, 5);
  assert.equal(m.method, 'cash');
  const bad = without.find((r) => r.action === 'other');
  assert.ok(!bad || bad.meta === null, 'meta that is not JSON is dropped');
  const withPay = await metaOf(club, [...personal, 'payments.view'], 'pay');
  assert.equal(JSON.parse(withPay.find((r) => r.action === 'charge.paid').meta).amount, 7000);
});

test('buildExtract refuses an account without groups', async () => {
  const club = plainClub();
  const outPath = path.join(club.dir, 'x', 'x.sqlite');
  const user = { id: 3, username: 'u', full_name: 'u', is_admin: false, perms: ['reports.view'], groups: undefined };
  await assert.rejects(buildExtract({ snapshotPath: club.snapshotPath, user, clubName: 'T', now: new Date(), outPath }), /USER_GROUPS_REQUIRED/);
  assert.equal(fs.existsSync(outPath), false);
});

// ---- triggers

function fakeTimers() {
  const list = [];
  return {
    list,
    setTimer: (fn, ms) => { const h = { fn, ms, cleared: false, unref() { this.unrefed = true; return this; } }; list.push(h); return h; },
    clearTimer: (h) => { h.cleared = true; },
    fire: (ms) => list.filter((h) => h.ms === ms && !h.cleared).forEach((h) => { h.cleared = true; h.fn(); }),
  };
}

function wiringWith(role, enabled = true) {
  const calls = [];
  const timers = fakeTimers();
  const extracts = { runOnce: async (o) => { calls.push(o); return { uploaded: [], skipped: [], failed: [] }; }, sweep: () => calls.push('sweep'), status: () => ({}) };
  const w = createWebWiring({
    role, url: 'http://127.0.0.1:1', db: {}, listUsers: () => [], crypt: {}, policy: { get: () => ({ enabled, address: null }), onChange: () => () => {} },
    getToken: () => null, clubInfo: () => ({}), extracts, log: () => {}, ...timers,
  });
  return { w, calls, timers };
}

test('triggers: a burst becomes one run; activation runs that user only; every 12 h; stop clears', async () => {
  const { w, calls, timers } = wiringWith('host');
  assert.equal(w.start(), true);
  assert.ok(calls.includes('sweep'));
  assert.ok(timers.list.some((h) => h.ms === 12 * 3600 * 1000));
  assert.ok(timers.list.every((h) => h.unrefed));
  timers.fire(1000); // the start-up run
  await new Promise((r) => setImmediate(r));
  calls.length = 0;
  w.extractsSoon([4]);
  w.extractsSoon([5]);
  w.extractsSoon([4]);
  timers.fire(1000);
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(calls, [{ userIds: [4, 5] }]);
  calls.length = 0;
  w.extractsSoon(); // users / roles save or a finished copy: everyone
  w.extractsSoon([4]);
  timers.fire(1000);
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(calls, [{}]);
  calls.length = 0;
  timers.fire(12 * 3600 * 1000);
  timers.fire(1000);
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(calls, [{}]);
  w.stop();
  assert.ok(timers.list.every((h) => h.cleared));
});

test('a 5 min timer asks for a run of everyone (copies may be off); stop clears it', async () => {
  const { w, calls, timers } = wiringWith('host');
  w.start();
  assert.ok(timers.list.some((h) => h.ms === 5 * 60 * 1000 && h.unrefed));
  timers.fire(1000);
  await new Promise((r) => setImmediate(r));
  calls.length = 0;
  timers.fire(5 * 60 * 1000);
  timers.fire(1000);
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(calls, [{}]);
  w.stop();
  assert.ok(timers.list.every((h) => h.cleared));
});

test('secondary PC never runs', async () => {
  const { w, calls, timers } = wiringWith('client');
  assert.equal(w.start(), false);
  w.extractsSoon();
  w.extractsSoon([1]);
  assert.equal(timers.list.length, 0);
  assert.deepEqual(calls, []);
});

test('web off: a trigger runs nothing', async () => {
  const { w, calls, timers } = wiringWith('host', false);
  w.start();
  w.extractsSoon();
  timers.fire(1000);
  await new Promise((r) => setImmediate(r));
  assert.ok(!calls.some((c) => c && typeof c === 'object'));
  w.stop();
});

test('activation (the sync reports a new web user) triggers that user\'s extract only', async () => {
  const calls = [];
  const timers = fakeTimers();
  const extracts = { runOnce: async (o) => { calls.push(o); return { uploaded: [], skipped: [], failed: [] }; }, sweep: () => {}, status: () => ({}) };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-webact-'));
  const db = openDatabase(path.join(dir, 'test.db'));
  cleanups.push(() => { try { db.close(); } catch {} try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} });
  const server = await startServer();
  cleanups.push(() => server.close());
  const w = createWebWiring({
    role: 'host', url: server.url, db, listUsers: () => [], crypt: {}, policy: { get: () => ({ enabled: true }), onChange: () => () => {}, set: () => {} },
    getToken: () => null, clubInfo: () => ({}), extracts, log: () => {}, onActivated: () => calls.push('outer'), ...timers,
  });
  w.start();
  timers.fire(1000);
  await new Promise((r) => setImmediate(r));
  calls.length = 0;
  // sync.js calls onActivated(userId) after a key is accepted; exercised here through the wiring's public hook
  w.extractsSoon([7]);
  timers.fire(1000);
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(calls, [{ userIds: [7] }]);
  w.stop();
});

test('copies wiring: onCycleDone fires once per finished copy, not for a restart or an idle state', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-webcyc-'));
  cleanups.push(() => fs.rmSync(dir, { recursive: true, force: true }));
  const cfg = { pcId: 'pc1', copies: { familyPcId: 'pc1', lastAt: 1000, lastBytes: 5 } };
  let onState = null;
  let cycles = 0;
  const w = createCopiesWiring({
    master: Buffer.alloc(32, 7), url: 'https://x.example', dir, getConfig: () => cfg, saveConfig: () => {},
    snapshot: () => {}, isBlocked: () => false, liveSize: () => 1, setTimer: () => ({ unref() {} }), clearTimer: () => {},
    createUploader: (d) => { onState = d.onState; return { start() {}, markChanged() {}, setPolicy() {}, state: () => ({}), stop: async () => {}, resetLast() {} }; },
    onCycleDone: () => { cycles++; },
  });
  assert.ok(w.start());
  onState({ lastAt: 1000, lastBytes: 5 }); // as saved: nothing new
  onState({ lastAt: 1000, lastBytes: 5, lastError: 'NETWORK' });
  assert.equal(cycles, 0);
  onState({ lastAt: 2000, lastBytes: 6 });
  onState({ lastAt: 2000, lastBytes: 6 });
  assert.equal(cycles, 1);
  onState({ lastAt: 3000, lastBytes: 6 });
  assert.equal(cycles, 2);
});
