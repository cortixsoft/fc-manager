// Web sync with the server (BL-29): user list, key check (HMAC), audit import, club info, backoff.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { openDatabase } = require('../electron/db');
const { createService } = require('../electron/service');
const { createWebPolicy } = require('../electron/web/policy');
const { createWebSync } = require('../electron/web/sync');
const { createWebWiring } = require('../electron/web/wiring');

const ADDRESS = 'https://club.example.com';
const crypt = { encrypt: (s) => 'enc:' + Buffer.from(s).toString('base64'), decrypt: (s) => Buffer.from(s.slice(4), 'base64').toString() };
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20, 1)]);

// A local server that follows the contract of src/web/sync.js in the server repo.
async function startServer() {
  const s = { reqs: [], token: 'tok-1', usersReply: () => ({ pendingKeys: [], audit: [], webName: 'club', webEnabled: true }), statusFor: {} };
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString();
      const rec = { method: req.method, url: req.url, headers: req.headers, body: raw ? JSON.parse(raw) : null };
      s.reqs.push(rec);
      const reply = (status, body, headers = {}) => { res.writeHead(status, { 'content-type': 'application/json', ...headers }); res.end(JSON.stringify(body)); };
      if (req.headers.authorization !== `Bearer ${s.token}`) return reply(401, { error: 'UNAUTHORIZED' });
      const forced = s.statusFor[req.url];
      if (forced) return reply(forced.status, forced.body || { error: 'X' }, forced.headers);
      if (req.url === '/v1/web/club') return reply(200, { ok: true, webName: 'club' });
      if (req.url === '/v1/web/users') return reply(200, s.usersReply(rec.body));
      if (/^\/v1\/web\/users\/\d+\/key$/.test(req.url)) return reply(200, { ok: true });
      reply(404, { error: 'NOT_FOUND' });
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  s.url = `http://127.0.0.1:${server.address().port}`;
  s.close = () => new Promise((r) => { server.closeAllConnections(); server.close(r); });
  s.on = (url) => s.reqs.filter((r) => r.url === url);
  return s;
}

const cleanups = [];
test.after(() => cleanups.forEach((f) => f()));

async function setup({ enabled = true, logo = null, name = 'FC Test' } = {}) {
  const server = await startServer();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-websync-'));
  const db = openDatabase(path.join(dir, 'test.db'));
  const stored = { value: enabled ? { enabled: true, address: ADDRESS } : { enabled: false, address: null } };
  const policy = createWebPolicy({ load: () => stored.value, save: (v) => { stored.value = v; } });
  const service = createService(db, { getWebPolicy: () => policy, crypt });
  const admin = service.call('users.save', { username: 'admin', password: 'admin1', perms: [] });
  assert.ok(admin.ok);
  const ctx = { token: service.call('auth.login', { username: 'admin', password: 'admin1' }).result.token };
  const call = (m, p) => service.call(m, p, ctx);
  const clock = { t: 1_800_000_000_000 };
  const activated = [];
  const club = { displayName: name, logoPng: logo };
  const sync = createWebSync({
    url: server.url, db, listUsers: service.webUsers.listForSync, crypt, policy, getToken: () => server.token, clubInfo: () => club,
    now: () => clock.t, onActivated: (id) => activated.push(id), log: () => {},
  });
  const mk = (username, perms = ['reports.dashboard', 'reports.view']) => call('users.save', { username, password: 'pw1234', perms }).result.id;
  const invite = (uid) => {
    const inv = call('webUsers.invite', { userId: uid });
    assert.ok(inv.ok, JSON.stringify(inv));
    const link = inv.result.link;
    return { secret: link.split('#')[1], inviteId: link.split('/invite/')[1].split('#')[0] };
  };
  cleanups.push(() => { server.close(); try { db.close(); } catch {} try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} });
  return { server, db, policy, service, call, mk, invite, sync, clock, activated, club, stored };
}

const mac = (secret, pub) => crypto.createHmac('sha256', Buffer.from(secret, 'base64url')).update(Buffer.from(pub, 'base64url')).digest('base64url');
const PUB = crypto.randomBytes(32).toString('base64url');
const row = (db, id) => db.prepare('SELECT * FROM web_users WHERE user_id = ?').get(id);
const acts = (db, like) => db.prepare('SELECT * FROM activity_log WHERE action LIKE ? ORDER BY id').all(like);
const cursor = (db) => db.prepare("SELECT value FROM settings WHERE key = 'web_audit_after'").get()?.value;

test('sends the user list and stores the audit cursor', async () => {
  const t = await setup();
  const uid = t.mk('boss');
  t.invite(uid);
  t.server.usersReply = () => ({
    pendingKeys: [], webName: 'club', webEnabled: true,
    audit: [{ id: 7, appUserId: uid, kind: 'login', at: 1_800_000_000_000, ip: '1.2.3.4', meta: { x: 1 } },
      { id: 9, appUserId: null, kind: 'login_fail', at: 1_800_000_001_000, ip: null, meta: null }],
  });
  const r = await t.sync.syncOnce();
  assert.deepEqual(r, { ok: true });
  const sent = t.server.on('/v1/web/users')[0].body;
  assert.equal(sent.auditAfter, 0);
  assert.equal(sent.users.length, 1);
  assert.equal(sent.users[0].appUserId, uid);
  assert.equal(sent.users[0].state, 'invited');
  assert.equal(cursor(t.db), '9');
  const a = acts(t.db, 'web.login%');
  assert.equal(a.length, 2);
  assert.equal(a[0].user, 'boss');
  assert.equal(a[0].details, null, 'the IP is never in details');
  assert.deepEqual(JSON.parse(a[0].meta), { x: 1, ip: '1.2.3.4' });
  assert.equal(a[1].user, '—');
  assert.equal(t.sync.status().online, true);
  assert.equal(t.sync.status().lastSyncAt, t.clock.t);
});

test('same list twice: the second reply has no new audit and no duplicate activity rows', async () => {
  const t = await setup();
  t.mk('boss');
  const all = [{ id: 3, appUserId: null, kind: 'login', at: 1_800_000_000_000, ip: 'a', meta: null }];
  t.server.usersReply = (body) => ({ pendingKeys: [], webName: 'c', webEnabled: true, audit: all.filter((e) => e.id > body.auditAfter) });
  await t.sync.syncOnce();
  await t.sync.syncOnce();
  assert.equal(t.server.on('/v1/web/users')[1].body.auditAfter, 3);
  assert.equal(acts(t.db, 'web.login').length, 1);
});

test('club info is sent once, again only when it changes; a non-PNG or big logo becomes null', async () => {
  const t = await setup({ logo: PNG });
  await t.sync.syncOnce();
  await t.sync.syncOnce();
  assert.equal(t.server.on('/v1/web/club').length, 1);
  assert.equal(t.server.on('/v1/web/club')[0].body.logoPng, PNG.toString('base64'));
  t.club.logoPng = Buffer.from('not a png at all');
  await t.sync.syncOnce();
  assert.equal(t.server.on('/v1/web/club').length, 2);
  assert.equal(t.server.on('/v1/web/club')[1].body.logoPng, null);
  t.club.logoPng = Buffer.concat([PNG, Buffer.alloc(101 * 1024)]);
  t.club.displayName = 'Other';
  await t.sync.syncOnce();
  assert.equal(t.server.on('/v1/web/club')[2].body.logoPng, null);
});

test('good pubMac: key ok, state active, secret cleared, onActivated called once', async () => {
  const t = await setup();
  const uid = t.mk('boss');
  const { secret } = t.invite(uid);
  t.server.usersReply = () => ({ pendingKeys: [{ appUserId: uid, pub: PUB, pubMac: mac(secret, PUB) }], audit: [], webName: 'c', webEnabled: true });
  await t.sync.syncOnce();
  const k = t.server.on(`/v1/web/users/${uid}/key`);
  assert.equal(k.length, 1);
  assert.deepEqual(k[0].body, { pub: PUB, ok: true });
  const r = row(t.db, uid);
  assert.equal(r.state, 'active');
  assert.equal(r.pub, PUB);
  assert.equal(r.invite_secret, null);
  assert.equal(r.pub_ok_at, t.clock.t);
  assert.equal(r.accepted_at, t.clock.t);
  assert.equal(acts(t.db, 'web.key_ok').length, 1);
  assert.deepEqual(t.activated, [uid]);
});

test('key ok survives a lost reply: the retry (row already active, same pub) is answered ok again', async () => {
  const t = await setup();
  const uid = t.mk('boss');
  const { secret } = t.invite(uid);
  t.server.usersReply = () => ({ pendingKeys: [{ appUserId: uid, pub: PUB, pubMac: mac(secret, PUB) }], audit: [], webName: 'c', webEnabled: true });
  t.server.statusFor[`/v1/web/users/${uid}/key`] = { status: 500 };
  const first = await t.sync.syncOnce();
  assert.equal(first.ok, false);
  assert.equal(row(t.db, uid).state, 'active'); // saved locally before the server was told
  delete t.server.statusFor[`/v1/web/users/${uid}/key`];
  t.clock.t += 10 * 60 * 1000;
  assert.deepEqual(await t.sync.syncOnce(), { ok: true });
  assert.equal(t.server.on(`/v1/web/users/${uid}/key`).at(-1).body.ok, true);
  assert.equal(acts(t.db, 'web.key_ok').length, 1);
  assert.deepEqual(t.activated, [uid]);
});

test('bad pubMac: key refused, state refused, secret cleared, activity web.key_refused', async () => {
  const t = await setup();
  const uid = t.mk('boss');
  t.invite(uid);
  t.server.usersReply = () => ({ pendingKeys: [{ appUserId: uid, pub: PUB, pubMac: mac(crypto.randomBytes(32).toString('base64url'), PUB) }], audit: [], webName: 'c', webEnabled: true });
  await t.sync.syncOnce();
  assert.deepEqual(t.server.on(`/v1/web/users/${uid}/key`)[0].body, { pub: PUB, ok: false });
  const r = row(t.db, uid);
  assert.equal(r.state, 'refused');
  assert.equal(r.invite_secret, null);
  assert.equal(acts(t.db, 'web.key_refused').length, 1);
  assert.deepEqual(t.activated, []);
});

test('a mac of the wrong length or text is refused, never accepted', async () => {
  const t = await setup();
  const uid = t.mk('boss');
  t.invite(uid);
  t.server.usersReply = () => ({ pendingKeys: [{ appUserId: uid, pub: PUB, pubMac: 'AAAA' }], audit: [], webName: 'c', webEnabled: true });
  await t.sync.syncOnce();
  assert.equal(t.server.on(`/v1/web/users/${uid}/key`)[0].body.ok, false);
});

test('undecryptable secret (crypt.decrypt throws): refused, no crash', async () => {
  const t = await setup();
  const uid = t.mk('boss');
  const { secret } = t.invite(uid);
  const broken = createWebSync({
    url: t.server.url, db: t.db, listUsers: t.service.webUsers.listForSync, policy: t.policy, getToken: () => t.server.token, clubInfo: () => t.club,
    crypt: { decrypt: () => { throw new Error('cannot decrypt'); } }, now: () => t.clock.t, onActivated: () => assert.fail('no'), log: () => {},
  });
  t.server.usersReply = () => ({ pendingKeys: [{ appUserId: uid, pub: PUB, pubMac: mac(secret, PUB) }], audit: [], webName: 'c', webEnabled: true });
  await broken.syncOnce();
  assert.equal(t.server.on(`/v1/web/users/${uid}/key`)[0].body.ok, false);
  assert.equal(row(t.db, uid).state, 'refused');
});

test('a refusal answered NOT_PENDING (409) counts as done', async () => {
  const t = await setup();
  const uid = t.mk('boss');
  t.invite(uid);
  t.server.usersReply = () => ({ pendingKeys: [{ appUserId: uid, pub: PUB, pubMac: 'AAAA' }], audit: [], webName: 'c', webEnabled: true });
  t.server.statusFor[`/v1/web/users/${uid}/key`] = { status: 409, body: { error: 'NOT_PENDING' } };
  assert.deepEqual(await t.sync.syncOnce(), { ok: true });
});

test('audit import is atomic: a failing cursor write leaves no activity rows; the next sync imports them once', async () => {
  const t = await setup();
  t.mk('boss');
  const all = [{ id: 1, appUserId: null, kind: 'login', at: 1_800_000_000_000, ip: 'a', meta: null }, { id: 2, appUserId: null, kind: 'logout', at: 1_800_000_000_500, ip: 'a', meta: null }];
  t.server.usersReply = (body) => ({ pendingKeys: [], webName: 'c', webEnabled: true, audit: all.filter((e) => e.id > body.auditAfter) });
  t.db.exec(`CREATE TRIGGER no_cursor BEFORE INSERT ON settings WHEN NEW.key = 'web_audit_after' BEGIN SELECT RAISE(ABORT, 'power cut'); END`);
  const r = await t.sync.syncOnce();
  assert.equal(r.ok, false);
  assert.equal(acts(t.db, 'web.%').length, 0);
  assert.equal(cursor(t.db), undefined);
  t.db.exec('DROP TRIGGER no_cursor');
  t.clock.t += 10 * 60 * 1000;
  assert.deepEqual(await t.sync.syncOnce(), { ok: true });
  assert.equal(acts(t.db, 'web.%').length, 2);
  assert.equal(cursor(t.db), '2');
  await t.sync.syncOnce();
  assert.equal(acts(t.db, 'web.%').length, 2);
});

test('audit text is plain: a weird kind and a huge meta are neutralised', async () => {
  const t = await setup();
  t.server.usersReply = () => ({ pendingKeys: [], webName: 'c', webEnabled: true, audit: [{ id: 1, appUserId: null, kind: '<b>x</b>', at: 1_800_000_000_000, ip: 'i'.repeat(500), meta: { big: 'z'.repeat(5000) } }] });
  await t.sync.syncOnce();
  const a = acts(t.db, 'web.%');
  assert.equal(a.length, 1);
  assert.match(a[0].action, /^web\.[a-z0-9_]+$/);
  assert.equal(a[0].details, null);
  assert.deepEqual(JSON.parse(a[0].meta), { ip: 'i'.repeat(64) }, 'a huge meta is dropped, the (cut) IP stays');
});

test('403 WEB_OFF: policy disabled, and no retry storm over a simulated hour', async () => {
  const t = await setup();
  t.server.statusFor['/v1/web/users'] = { status: 403, body: { error: 'WEB_OFF' } };
  const r = await t.sync.syncOnce();
  assert.equal(r.reason, 'WEB_OFF');
  assert.equal(t.policy.get().enabled, false);
  const before = t.server.reqs.length;
  for (let i = 0; i < 120; i++) { t.clock.t += 30 * 1000; await t.sync.syncOnce(); }
  assert.equal(t.server.reqs.length, before);
});

test('failures back off 60 s / 5 min / 15 min / 60 min: at most 4 requests in the first hour', async () => {
  const t = await setup();
  t.server.statusFor['/v1/web/users'] = { status: 500 };
  t.server.statusFor['/v1/web/club'] = { status: 200, body: { ok: true } };
  let attempts = 0;
  for (let i = 0; i < 120; i++) {
    const r = await t.sync.syncOnce();
    if (r.reason !== 'BACKOFF') attempts++;
    t.clock.t += 30 * 1000;
  }
  assert.ok(attempts <= 4, `attempts ${attempts}`);
  assert.ok(attempts >= 3);
  assert.match(t.sync.status().lastError, /HTTP 500/);
});

test('webEnabled:false in the reply switches the policy off', async () => {
  const t = await setup();
  t.server.usersReply = () => ({ pendingKeys: [], audit: [], webName: 'c', webEnabled: false });
  const r = await t.sync.syncOnce();
  assert.equal(r.reason, 'WEB_OFF');
  assert.equal(t.policy.get().enabled, false);
});

test('policy disabled: no request at all', async () => {
  const t = await setup({ enabled: false });
  assert.deepEqual(await t.sync.syncOnce(), { ok: false, reason: 'WEB_OFF' });
  assert.equal(t.server.reqs.length, 0);
});

test('429 with Retry-After is honoured', async () => {
  const t = await setup();
  t.server.statusFor['/v1/web/users'] = { status: 429, headers: { 'retry-after': '120' } };
  await t.sync.syncOnce();
  const n = t.server.reqs.length;
  t.clock.t += 60 * 1000;
  assert.equal((await t.sync.syncOnce()).reason, 'BACKOFF');
  assert.equal(t.server.reqs.length, n);
});

test('removed row is deleted locally after the server stops listing it', async () => {
  const t = await setup();
  const uid = t.mk('boss');
  t.invite(uid);
  t.call('webUsers.remove', { userId: uid });
  assert.equal(row(t.db, uid).state, 'removed');
  await t.sync.syncOnce();
  assert.equal(t.server.on('/v1/web/users')[0].body.users[0].state, 'removed');
  assert.equal(row(t.db, uid), undefined);
});

test('a user who lost the reports right is sent as removed (row kept)', async () => {
  const t = await setup();
  const uid = t.mk('boss');
  t.invite(uid);
  t.call('users.save', { id: uid, username: 'boss', perms: [] });
  await t.sync.syncOnce();
  assert.equal(t.server.on('/v1/web/users')[0].body.users[0].state, 'removed');
  assert.ok(row(t.db, uid));
});

test('deactivated user is sent as removed', async () => {
  const t = await setup();
  const uid = t.mk('boss');
  t.invite(uid);
  t.db.prepare('UPDATE users SET active = 0 WHERE id = ?').run(uid);
  await t.sync.syncOnce();
  assert.equal(t.server.on('/v1/web/users')[0].body.users[0].state, 'removed');
});

test('nothing secret is logged', async () => {
  const t = await setup();
  const uid = t.mk('boss');
  const { secret } = t.invite(uid);
  const lines = [];
  const s = createWebSync({
    url: t.server.url, db: t.db, listUsers: t.service.webUsers.listForSync, crypt, policy: t.policy, getToken: () => t.server.token, clubInfo: () => t.club,
    now: () => t.clock.t, onActivated: () => {}, log: (...a) => lines.push(a.join(' ')),
  });
  t.server.usersReply = () => ({ pendingKeys: [{ appUserId: uid, pub: PUB, pubMac: mac(secret, PUB) }], audit: [], webName: 'c', webEnabled: true });
  await s.syncOnce();
  const all = lines.join('\n');
  assert.ok(!all.includes(secret) && !all.includes(PUB) && !all.includes(t.server.token));
});

test('secondary PC never starts the wiring', () => {
  let timers = 0;
  const w = createWebWiring({
    role: 'client', url: 'http://127.0.0.1:1', db: null, crypt, policy: { get: () => ({ enabled: true }), onChange: () => assert.fail('no') },
    getToken: () => 't', clubInfo: () => ({}), setTimer: () => { timers++; return {}; }, clearTimer: () => {}, log: () => {},
  });
  assert.equal(w.start(), false);
  assert.equal(timers, 0);
});

test('host wiring: timer every 5 min (unref), kick runs one sync, stop clears everything', async () => {
  const t = await setup();
  const timers = [];
  const w = createWebWiring({
    role: 'host', url: t.server.url, db: t.db, listUsers: t.service.webUsers.listForSync, crypt, policy: t.policy, getToken: () => t.server.token, clubInfo: () => t.club,
    now: () => t.clock.t, onActivated: () => {}, log: () => {},
    setTimer: (fn, ms) => { const h = { fn, ms, unref() { this.unrefed = true; return this; }, cleared: false }; timers.push(h); return h; },
    clearTimer: (h) => { h.cleared = true; },
  });
  assert.equal(w.start(), true);
  assert.ok(timers.some((h) => h.ms === 5 * 60 * 1000));
  assert.ok(timers.every((h) => h.unrefed));
  await w.kick();
  assert.ok(timers.some((h) => h.ms === 1000)); // a kick is debounced, not immediate
  await w.runNow();
  assert.equal(t.server.on('/v1/web/users').length, 1);
  w.stop();
  assert.ok(timers.every((h) => h.cleared));
});

test('the service reports invites, removals and users/roles saves (not reads) to the web wiring', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-webkick-'));
  const db = openDatabase(path.join(dir, 'test.db'));
  let kicks = 0;
  const policy = { get: () => ({ enabled: true, address: ADDRESS }) };
  const service = createService(db, { getWebPolicy: () => policy, crypt, onWebChange: () => kicks++ });
  service.call('users.save', { username: 'admin', password: 'admin1', perms: [] });
  const token = service.call('auth.login', { username: 'admin', password: 'admin1' }).result.token;
  const after = kicks;
  assert.ok(after >= 1);
  service.call('users.list', {}, { token });
  assert.equal(kicks, after);
  const id = service.call('users.save', { username: 'b', password: 'pw1234', perms: ['reports.dashboard', 'reports.view'] }, { token }).result.id;
  service.call('webUsers.invite', { userId: id }, { token });
  assert.ok(kicks >= after + 2);
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('a bad audit event (at=1e300) is skipped, the cursor passes it, and a pending key in the same reply is still answered', async () => {
  const t = await setup();
  const uid = t.mk('boss');
  const { secret } = t.invite(uid);
  t.server.usersReply = () => ({
    pendingKeys: [{ appUserId: uid, pub: PUB, pubMac: mac(secret, PUB) }], webName: 'c', webEnabled: true,
    audit: [{ id: 4, appUserId: null, kind: 'login', at: 1e300, ip: 'a', meta: null }, { id: 5, appUserId: null, kind: 'logout', at: 1_800_000_000_000, ip: 'a', meta: null }],
  });
  assert.deepEqual(await t.sync.syncOnce(), { ok: true });
  assert.equal(cursor(t.db), '5');
  assert.equal(acts(t.db, 'web.login').length, 0);
  assert.equal(acts(t.db, 'web.logout').length, 1);
  assert.equal(row(t.db, uid).state, 'active');
});

test('key answered while the audit import fails: the key still goes through', async () => {
  const t = await setup();
  const uid = t.mk('boss');
  const { secret } = t.invite(uid);
  t.server.usersReply = () => ({ pendingKeys: [{ appUserId: uid, pub: PUB, pubMac: mac(secret, PUB) }], webName: 'c', webEnabled: true, audit: [{ id: 1, appUserId: null, kind: 'login', at: 1_800_000_000_000, ip: 'a', meta: null }] });
  t.db.exec(`CREATE TRIGGER no_cursor BEFORE INSERT ON settings WHEN NEW.key = 'web_audit_after' BEGIN SELECT RAISE(ABORT, 'x'); END`);
  assert.equal((await t.sync.syncOnce()).ok, false);
  assert.equal(t.server.on(`/v1/web/users/${uid}/key`).length, 1);
  assert.equal(row(t.db, uid).state, 'active');
});

for (const code of ['PUB_CHANGED', 'NOT_PENDING']) {
  test(`409 ${code} on an ok=true answer: local row becomes refused, onActivated not called`, async () => {
    const t = await setup();
    const uid = t.mk('boss');
    const { secret } = t.invite(uid);
    t.server.usersReply = () => ({ pendingKeys: [{ appUserId: uid, pub: PUB, pubMac: mac(secret, PUB) }], audit: [], webName: 'c', webEnabled: true });
    t.server.statusFor[`/v1/web/users/${uid}/key`] = { status: 409, body: { error: code } };
    assert.deepEqual(await t.sync.syncOnce(), { ok: true });
    const r = row(t.db, uid);
    assert.equal(r.state, 'refused');
    assert.equal(r.pub, null);
    assert.equal(acts(t.db, 'web.key_refused').length, 1);
    assert.deepEqual(t.activated, []);
  });
}

test('deactivated user: sent removed, row marked removed with a "(no access)" log line, deleted at the next sync; reactivated is not sent', async () => {
  const t = await setup();
  const uid = t.mk('boss');
  t.invite(uid);
  t.db.prepare('UPDATE users SET active = 0 WHERE id = ?').run(uid);
  await t.sync.syncOnce();
  assert.equal(row(t.db, uid).state, 'removed');
  const a = acts(t.db, 'web.remove');
  assert.equal(a.length, 1);
  assert.equal(a[0].details, 'boss (no access)');
  t.clock.t += 1000;
  await t.sync.syncOnce();
  assert.equal(row(t.db, uid), undefined);
  t.db.prepare('UPDATE users SET active = 1 WHERE id = ?').run(uid);
  await t.sync.syncOnce();
  assert.equal(t.server.on('/v1/web/users').at(-1).body.users.length, 0);
});

test('a key for an invite that was replaced while the request was in flight is not decided', async () => {
  const t = await setup();
  const uid = t.mk('boss');
  const { secret } = t.invite(uid);
  t.server.usersReply = () => {
    t.invite(uid); // admin re-invites while the reply is on its way
    return { pendingKeys: [{ appUserId: uid, pub: PUB, pubMac: mac(secret, PUB) }], audit: [], webName: 'c', webEnabled: true };
  };
  await t.sync.syncOnce();
  assert.equal(t.server.on(`/v1/web/users/${uid}/key`).length, 0);
  assert.equal(row(t.db, uid).state, 'invited');
});

test('404 from the server (no web domain) switches the policy off like WEB_OFF', async () => {
  const t = await setup();
  t.server.statusFor['/v1/web/club'] = { status: 404, body: { error: 'NOT_FOUND' } };
  assert.equal((await t.sync.syncOnce()).reason, 'WEB_OFF');
  assert.equal(t.policy.get().enabled, false);
});
