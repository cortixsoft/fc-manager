// BL-29 Plan 3, final-review fix wave: user delete, long names, restore vs the server's counters, activity flood,
// money / IP in the extract's activity, stop of the wiring, early refusals of an upload, invite with a request id.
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
const { createWebPolicy } = require('../electron/web/policy');
const { createWebSync } = require('../electron/web/sync');
const { createWebWiring } = require('../electron/web/wiring');
const { createWebExtracts } = require('../electron/web/extracts');
const { buildExtract } = require('../electron/webExtract');
const dec = require('./helpers/copiesDecrypt');

const ADDRESS = 'https://club.example.com';
const crypt = { encrypt: (s) => 'enc:' + Buffer.from(s).toString('base64'), decrypt: (s) => Buffer.from(s.slice(4), 'base64').toString() };
const sqlq = (p) => p.replace(/'/g, "''");
const row = (db, id) => db.prepare('SELECT * FROM web_users WHERE user_id = ?').get(id);
const acts = (db, like) => db.prepare('SELECT * FROM activity_log WHERE action LIKE ? ORDER BY id').all(like);
const cleanups = [];
test.after(() => cleanups.forEach((f) => f()));

// A local server that follows the contract of src/web/sync.js in the server repo.
async function startServer() {
  const s = { reqs: [], token: 'tok-1', usersReply: () => ({ pendingKeys: [], audit: [], webName: 'c', webEnabled: true }), statusFor: {} };
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString();
      const rec = { method: req.method, url: req.url, body: raw ? JSON.parse(raw) : null };
      s.reqs.push(rec);
      const reply = (status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
      const forced = s.statusFor[req.url];
      if (forced) return reply(forced.status, forced.body || { error: 'X' });
      if (req.url === '/v1/web/club') return reply(200, { ok: true });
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

async function setup({ withServer = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-finalfix-'));
  const db = openDatabase(path.join(dir, 'test.db'));
  const stored = { value: { enabled: true, address: ADDRESS } };
  const policy = createWebPolicy({ load: () => stored.value, save: (v) => { stored.value = v; } });
  const service = createService(db, { getWebPolicy: () => policy, crypt });
  assert.ok(service.call('users.save', { username: 'admin', password: 'admin1', perms: [] }).ok);
  const ctx = { token: service.call('auth.login', { username: 'admin', password: 'admin1' }).result.token };
  const call = (m, p, extra) => service.call(m, p, { ...ctx, ...extra });
  const mk = (username, extra = {}) => {
    const r = call('users.save', { username, password: 'pw1234', perms: ['reports.dashboard', 'reports.view'], ...extra });
    assert.ok(r.ok, JSON.stringify(r));
    return r.result.id;
  };
  const t = { dir, db, policy, service, call, mk, clock: { t: 1_800_000_000_000 } };
  if (withServer) {
    t.server = await startServer();
    t.club = { displayName: 'FC', logoPng: null };
    t.logs = [];
    t.sync = createWebSync({
      url: t.server.url, db, listUsers: service.webUsers.listForSync, crypt, policy, getToken: () => t.server.token, clubInfo: () => t.club,
      now: () => t.clock.t, log: (...a) => t.logs.push(a.join(' ')),
    });
    cleanups.push(() => t.server.close());
  }
  cleanups.push(() => { try { db.close(); } catch {} try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} });
  return t;
}

// ---------------------------------------------------------------- I1

test('I1: deleting a user with a web row works in every state, and the row and extract settings go with it', async () => {
  const t = await setup();
  for (const state of ['invited', 'active', 'refused', 'removed']) {
    const id = t.mk(`u_${state}`);
    assert.ok(t.call('webUsers.invite', { userId: id }).ok);
    if (state !== 'invited') t.db.prepare('UPDATE web_users SET state = ? WHERE user_id = ?').run(state, id);
    t.db.prepare("INSERT INTO settings (key, value) VALUES (?, '1'), (?, '2')").run(`web_extract_key_${id}`, `web_extract_at_${id}`);
    const r = t.call('users.delete', { id });
    assert.equal(r.ok, true, `${state}: ${JSON.stringify(r)}`);
    assert.equal(row(t.db, id), undefined, state);
    assert.equal(t.db.prepare('SELECT COUNT(*) n FROM settings WHERE key LIKE ?').get(`web_extract_%_${id}`).n, 0, `${state}: settings`);
  }
});

test('I1: invite, untick (remove), delete', async () => {
  const t = await setup();
  const id = t.mk('coach');
  t.call('webUsers.invite', { userId: id });
  t.call('webUsers.remove', { userId: id });
  assert.equal(t.call('users.delete', { id }).ok, true);
});

test('I1: web_users cascades on the database level (v48), and the rebuild keeps the rows of an older database', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-finalfix-mig-'));
  cleanups.push(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'm.db');
  let db = openDatabase(file);
  const fk = db.prepare('PRAGMA foreign_key_list(web_users)').all();
  assert.equal(fk[0].on_delete, 'CASCADE');
  // back to the v47 table, with a row
  db.exec(`DROP TABLE web_users; CREATE TABLE web_users (user_id INTEGER PRIMARY KEY REFERENCES users(id), state TEXT NOT NULL CHECK (state IN ('invited','active','refused','removed')),
    invite_id TEXT, invite_secret TEXT, invite_expires_at INTEGER, accepted_at INTEGER, pub TEXT, pub_ok_at INTEGER, reset_count INTEGER NOT NULL DEFAULT 0,
    synced_at INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`);
  db.prepare("INSERT INTO users (username, password_hash, is_admin, active) VALUES ('a', 'x', 0, 1)").run();
  const uid = db.prepare("SELECT id FROM users WHERE username = 'a'").get().id;
  db.prepare("INSERT INTO web_users (user_id, state, invite_id, reset_count, created_at, updated_at) VALUES (?, 'invited', 'inv', 4, 1, 1)").run(uid);
  db.exec('PRAGMA user_version = 47');
  db.close();
  db = openDatabase(file);
  assert.equal(db.prepare('PRAGMA user_version').get().user_version >= 48, true);
  assert.deepEqual(db.prepare('SELECT state, invite_id, reset_count FROM web_users').all().map((r) => ({ ...r })), [{ state: 'invited', invite_id: 'inv', reset_count: 4 }]);
  db.prepare('DELETE FROM users WHERE id = ?').run(uid);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM web_users').get().n, 0);
  db.close();
});

// ---------------------------------------------------------------- I2

test('I2: displayName is cut to 80 code points; a username over 64 is refused for an invite and never sent', async () => {
  const t = await setup();
  const long = t.mk('coach', { full_name: '😀'.repeat(90) });
  t.call('webUsers.invite', { userId: long });
  const sent = t.service.webUsers.listForSync();
  assert.equal(Array.from(sent[0].displayName).length, 80);
  assert.equal(sent[0].displayName.length, 160, 'whole code points, no half pair');

  const name = 'n'.repeat(65);
  const bad = t.mk(name);
  const r = t.call('webUsers.invite', { userId: bad });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'WEB_USERNAME_LONG');
  assert.equal(row(t.db, bad), undefined);
  // a row that exists anyway (older data) is not sent
  t.db.prepare("INSERT INTO web_users (user_id, state, reset_count, created_at, updated_at) VALUES (?, 'invited', 1, 1, 1)").run(bad);
  assert.deepEqual(t.service.webUsers.listForSync().map((u) => u.appUserId), [long]);
  const { dictionaries } = await import('../electron/locales.mjs');
  assert.ok(dictionaries.en['error.WEB_USERNAME_LONG'] && dictionaries.hy['error.WEB_USERNAME_LONG']);
});

test('I2: a club-info failure is logged and the users round still runs; WEB_OFF still stops', async () => {
  const t = await setup({ withServer: true });
  t.mk('coach');
  t.server.statusFor['/v1/web/club'] = { status: 400, body: { error: 'BAD_LOGO' } };
  const r = await t.sync.syncOnce();
  assert.deepEqual(r, { ok: true });
  assert.equal(t.server.on('/v1/web/users').length, 1);
  assert.ok(t.logs.some((l) => /club info failed/.test(l)));
  t.server.statusFor['/v1/web/club'] = { status: 403, body: { error: 'WEB_OFF' } };
  t.club.displayName = 'Other';
  const off = await t.sync.syncOnce();
  assert.equal(off.reason, 'WEB_OFF');
});

// ---------------------------------------------------------------- I3

// A server that remembers what it was told, like src/web/sync.js: applies only a higher resetCount.
function memoryServer(t, initial = {}) {
  const mem = new Map(Object.entries(initial).map(([k, v]) => [Number(k), v]));
  t.server.usersReply = (body) => {
    for (const u of body.users) {
      const e = mem.get(u.appUserId);
      if (u.state === 'removed') { mem.delete(u.appUserId); continue; }
      if (!e) mem.set(u.appUserId, { resetCount: u.resetCount, state: 'invited', inviteHash: u.inviteHash });
      else if (u.resetCount > e.resetCount) mem.set(u.appUserId, { resetCount: u.resetCount, state: 'invited', inviteHash: u.inviteHash });
    }
    return {
      pendingKeys: [], audit: [], webName: 'c', webEnabled: true,
      users: [...mem.entries()].map(([appUserId, e]) => ({ appUserId, resetCount: e.resetCount, state: e.state, inviteHash: e.inviteHash })),
    };
  };
  return mem;
}

test('I3: the server holds a higher counter (older data restored): ours jumps above it and the SAME invite is sent again', async () => {
  const t = await setup({ withServer: true });
  const id = t.mk('coach');
  const link = t.call('webUsers.invite', { userId: id }).result.link; // reset_count 1
  memoryServer(t, { [id]: { resetCount: 5, state: 'invited', inviteHash: 'f'.repeat(64) } });
  assert.deepEqual(await t.sync.syncOnce(), { ok: true });
  assert.equal(row(t.db, id).reset_count, 6);
  const sent = t.server.on('/v1/web/users').map((r) => r.body.users[0]);
  assert.equal(sent[0].resetCount, 1);
  assert.equal(sent[1].resetCount, 6, 're-sent in the same sync');
  assert.equal(sent.length, 2, 'then it is settled');
  assert.equal(sent[1].inviteHash, crypto.createHash('sha256').update(link.split('/invite/')[1].split('#')[0]).digest('hex'));
  assert.equal(t.call('webUsers.link', { userId: id }).result.link, link, 'no new link');
});

test('I3: equal counter but another invite on the server is a lost invite; the same invite on the server is fine', async () => {
  const t = await setup({ withServer: true });
  const id = t.mk('coach');
  t.call('webUsers.invite', { userId: id });
  const mem = memoryServer(t, { [id]: { resetCount: 1, state: 'invited', inviteHash: 'e'.repeat(64) } });
  await t.sync.syncOnce();
  assert.equal(row(t.db, id).reset_count, 2);
  assert.equal(mem.get(id).resetCount, 2);
  const before = t.server.on('/v1/web/users').length;
  await t.sync.syncOnce();
  assert.equal(t.server.on('/v1/web/users').length, before + 1, 'quiet now: one request');
  assert.equal(row(t.db, id).reset_count, 2);
});

test('I3: a normal invite (server counter equal, key pending) is left alone', async () => {
  const t = await setup({ withServer: true });
  const id = t.mk('coach');
  t.call('webUsers.invite', { userId: id });
  const hash = t.service.webUsers.listForSync()[0].inviteHash;
  memoryServer(t, { [id]: { resetCount: 1, state: 'key_pending', inviteHash: hash } });
  await t.sync.syncOnce();
  assert.equal(row(t.db, id).reset_count, 1);
  assert.equal(t.server.on('/v1/web/users').length, 1);
});

test('I3: active here but the server holds no key: refused, with a log line that says so; key_pending / active stay', async () => {
  const t = await setup({ withServer: true });
  const a = t.mk('alpha'); const b = t.mk('beta'); const c = t.mk('gamma');
  for (const id of [a, b, c]) {
    t.call('webUsers.invite', { userId: id });
    t.db.prepare("UPDATE web_users SET state = 'active', pub = 'P', invite_secret = NULL WHERE user_id = ?").run(id);
  }
  memoryServer(t, {
    [a]: { resetCount: 1, state: 'invited', inviteHash: null },
    [b]: { resetCount: 1, state: 'key_pending', inviteHash: null },
    [c]: { resetCount: 1, state: 'active', inviteHash: null },
  });
  await t.sync.syncOnce();
  assert.equal(row(t.db, a).state, 'refused');
  assert.equal(row(t.db, a).pub, null);
  assert.equal(row(t.db, b).state, 'active');
  assert.equal(row(t.db, c).state, 'active');
  const lines = acts(t.db, 'web.key_refused');
  assert.equal(lines.length, 1);
  assert.equal(lines[0].details, 'alpha (server)');
});

test('I3: after a data restore every counter jumps by 1000 and every invited row becomes removed (its link is dead)', async () => {
  const t = await setup();
  const inv = t.mk('inv'); const act = t.mk('act'); const ref = t.mk('ref');
  for (const id of [inv, act, ref]) t.call('webUsers.invite', { userId: id });
  t.db.prepare("UPDATE web_users SET state = 'active', pub = 'P', invite_secret = NULL WHERE user_id = ?").run(act);
  t.db.prepare("UPDATE web_users SET state = 'refused', invite_secret = NULL WHERE user_id = ?").run(ref);
  t.service.webUsers.afterRestore();
  assert.deepEqual([inv, act, ref].map((id) => row(t.db, id).state), ['removed', 'active', 'refused']);
  assert.deepEqual([inv, act, ref].map((id) => row(t.db, id).reset_count), [1001, 1001, 1001]);
  assert.equal(row(t.db, inv).invite_secret, null);
  assert.equal(t.call('webUsers.link', { userId: inv }).result.link, null);
  assert.equal(t.service.webUsers.listForSync().find((u) => u.appUserId === inv).state, 'removed');
});

// ---------------------------------------------------------------- I4

test('I4: extract_received / extract_fetched / key_ok / key_refused are not imported (cursor moves); IP only in meta', async () => {
  const t = await setup({ withServer: true });
  const at = 1_800_000_000_000;
  t.server.usersReply = () => ({
    pendingKeys: [], webName: 'c', webEnabled: true,
    audit: [
      { id: 1, appUserId: null, kind: 'extract_received', at, ip: '1.1.1.1', meta: { size: 1 } },
      { id: 2, appUserId: null, kind: 'extract_fetched', at, ip: '1.1.1.1', meta: null },
      { id: 3, appUserId: null, kind: 'key_ok', at, ip: '1.1.1.1', meta: null },
      { id: 4, appUserId: null, kind: 'key_refused', at, ip: '1.1.1.1', meta: null },
      { id: 5, appUserId: null, kind: 'login', at, ip: '9.9.9.9', meta: null },
    ],
  });
  await t.sync.syncOnce();
  const list = acts(t.db, 'web.%');
  assert.deepEqual(list.map((r) => r.action), ['web.login']);
  assert.equal(list[0].details, null);
  assert.deepEqual(JSON.parse(list[0].meta), { ip: '9.9.9.9' });
  assert.equal(t.db.prepare("SELECT value FROM settings WHERE key = 'web_audit_after'").get().value, '5');
});

test('I4: every kind the server can still send has a label in hy and en', async () => {
  const { dictionaries } = await import('../electron/locales.mjs');
  // addAudit(...) calls of the server repo: auth.js, routes.js (export | print), sync.js
  const kinds = ['login', 'login_fail', 'login_new_device', 'logout', 'enrolled', 'enroll_fail', 'password_changed', 'export', 'print'];
  for (const k of kinds) for (const lang of ['en', 'hy']) assert.ok(dictionaries[lang][`activity.web.${k}`], `${lang} ${k}`);
});

function activityClub(rows) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-finalfix-club-'));
  const db = openDatabase(path.join(dir, 'test.db'));
  cleanups.push(() => { try { db.close(); } catch {} try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} });
  for (const r of rows) db.prepare('INSERT INTO activity_log (user, action, details, meta) VALUES (?, ?, ?, ?)').run(r.user || 'u', r.action, r.details ?? null, r.meta == null ? null : JSON.stringify(r.meta));
  const snapshotPath = path.join(dir, 'snap.db');
  db.exec(`VACUUM INTO '${sqlq(snapshotPath)}'`);
  return { dir, snapshotPath };
}

async function extractRows(club, user, name) {
  const outPath = path.join(club.dir, `${name}.sqlite`);
  await buildExtract({ snapshotPath: club.snapshotPath, user: { id: 3, username: name, full_name: name, groups: null, ...user }, clubName: 'T', now: new Date(), outPath });
  const x = new DatabaseSync(outPath, { readOnly: true });
  const rows = x.prepare('SELECT action, details, meta FROM activity_log ORDER BY id').all().map((r) => ({ ...r, meta: r.meta == null ? null : JSON.parse(r.meta) }));
  x.close();
  return rows;
}

test('I4: meta.ip is dropped from a non-admin extract and kept in an admin one', async () => {
  const club = activityClub([{ action: 'web.login', meta: { ip: '9.9.9.9', report: 'x' } }]);
  const personal = ['reports.dashboard', 'students.view', 'students.personal', 'payments.view'];
  const user = await extractRows(club, { is_admin: false, perms: personal }, 'user');
  assert.deepEqual(user[0].meta, { report: 'x' });
  const nopersonal = await extractRows(club, { is_admin: false, perms: ['reports.dashboard', 'payments.view'] }, 'nopers');
  assert.ok(!nopersonal[0].meta || !('ip' in nopersonal[0].meta));
  const admin = await extractRows(club, { is_admin: true, perms: [] }, 'admin');
  assert.equal(admin[0].meta.ip, '9.9.9.9');
});

// ---------------------------------------------------------------- M4

test('M4: without payments.view money is removed at any depth, in changes entries too; charge.* / payment.* text is blanked', async () => {
  const club = activityClub([
    { action: 'charge.updated', details: 'Ann — 7000', meta: { chargeId: 1, before: { amount: 5000, method: 'cash', nested: { paid: 3 } }, after: { price: 9, note: 'ok' } } },
    { action: 'student.updated', details: 'Ann', meta: { changes: [['monthly_fee', 1, 2], ['phone', 'a', 'b'], ['discount', 0, 5]] } },
    { action: 'payment.refund', details: 'Ann — 100', meta: { list: [{ total: 1, x: 2 }] } },
    { action: 'group.created', details: 'U12' },
  ]);
  const base = ['reports.dashboard', 'students.view', 'students.personal'];
  const rows = await extractRows(club, { is_admin: false, perms: base }, 'nopay');
  const by = (a) => rows.find((r) => r.action === a);
  assert.deepEqual(by('charge.updated').meta, { chargeId: 1, before: { method: 'cash', nested: {} }, after: { note: 'ok' } });
  assert.deepEqual(by('student.updated').meta, { changes: [['phone', 'a', 'b']] });
  assert.deepEqual(by('payment.refund').meta, { list: [{ x: 2 }] });
  assert.equal(by('charge.updated').details, null);
  assert.equal(by('payment.refund').details, null);
  assert.equal(by('group.created').details, 'U12');
  const withPay = await extractRows(club, { is_admin: false, perms: [...base, 'payments.view'] }, 'pay');
  assert.equal(withPay.find((r) => r.action === 'charge.updated').meta.before.amount, 5000);
  assert.equal(withPay.find((r) => r.action === 'charge.updated').details, 'Ann — 7000');
});

// ---------------------------------------------------------------- M5, M6 (extracts)

async function extractsSetup(fetchImpl) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-finalfix-ex-'));
  const db = openDatabase(path.join(dir, 'test.db'));
  const service = createService(db, {});
  assert.ok(service.call('users.save', { username: 'admin', password: 'admin1', perms: [] }).ok);
  const ctx = { token: service.call('auth.login', { username: 'admin', password: 'admin1' }).result.token };
  const people = [];
  for (let i = 1; i <= 2; i++) {
    const r = service.call('users.save', { username: `u${i}`, password: 'pw1234', perms: ['reports.dashboard', 'reports.view'] }, ctx);
    const raw = dec.publicRawFromKey(crypto.generateKeyPairSync('x25519').publicKey);
    db.prepare("INSERT INTO web_users (user_id, state, pub, reset_count, created_at, updated_at) VALUES (?, 'active', ?, 1, 1, 1)").run(r.result.id, raw.toString('base64url'));
    people.push(r.result.id);
  }
  const clock = { t: Date.UTC(2026, 11, 7, 10, 0, 0) };
  const ex = createWebExtracts({
    url: 'http://127.0.0.1:1', dir: path.join(dir, 'web-tmp'), db, getToken: () => 'tok', fetchImpl,
    snapshot: (f) => db.exec(`VACUUM INTO '${sqlq(f)}'`), publicUserOf: (id) => service.webUsers.accountOf(id),
    clubName: () => 'FC', clockNow: () => new Date(clock.t), dataStamp: () => 1,
  });
  cleanups.push(() => { try { db.close(); } catch {} try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} });
  return { ex, people, clock, tmp: path.join(dir, 'web-tmp') };
}

const jsonRes = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers });

test('M5: an aborted signal aborts the upload in flight and skips the remaining users (no failure, no backoff)', async () => {
  const seen = [];
  let hang = true;
  let started;
  const inFlight = new Promise((r) => { started = r; });
  const t = await extractsSetup((url, opts) => new Promise((resolve, reject) => {
    seen.push(url);
    if (!hang) return resolve(jsonRes(200, { ok: true }));
    started();
    opts.signal.addEventListener('abort', () => reject(new Error('aborted')));
  }));
  const ctrl = new AbortController();
  const run = t.ex.runOnce({}, ctrl.signal);
  await inFlight;
  ctrl.abort();
  const r = await run;
  assert.equal(seen.length, 1, 'the second user is never started');
  assert.deepEqual(r.failed, []);
  assert.deepEqual(r.uploaded, []);
  assert.equal(r.skipped.length, 2);
  assert.deepEqual(fs.readdirSync(t.tmp), [], 'no file left');
  // no backoff was set: the next run goes straight to the server
  seen.length = 0;
  hang = false;
  assert.equal((await t.ex.runOnce({})).uploaded.length, 2);
});

test('M5: the wiring passes a signal to the extracts and stop() aborts it; no re-run after stop', async () => {
  let signal = null;
  let release;
  const gate = new Promise((r) => { release = r; });
  const timers = [];
  const calls = [];
  const extracts = { runOnce: async (o, s) => { calls.push(o); signal = s; await gate; return { uploaded: [], skipped: [], failed: [] }; }, sweep: () => {}, status: () => ({}) };
  const policy = { get: () => ({ enabled: true, address: ADDRESS }), onChange: () => () => {} };
  const w = createWebWiring({
    role: 'host', policy, extracts, setTimer: (fn, ms) => { const h = { fn, ms, unref() {} }; timers.push(h); return h; }, clearTimer: () => {},
    url: 'http://127.0.0.1:1', db: {}, listUsers: () => [], crypt, getToken: () => null, clubInfo: () => ({}),
  });
  w.start();
  w.extractsSoon([7]);
  timers.find((h) => h.ms === 1000).fn();
  await new Promise((r) => setImmediate(r));
  assert.ok(signal && !signal.aborted);
  w.stop();
  assert.equal(signal.aborted, true);
  release();
  await new Promise((r) => setImmediate(r));
  assert.equal(calls.length, 1);
});

test('M5: a sync that is kicked while running does not run again after stop()', async () => {
  const s = await setup();
  const timers = [];
  let release;
  const gate = new Promise((r) => { release = r; });
  let requests = 0;
  const fetchImpl = async () => { requests++; await gate; return jsonRes(200, { ok: true, pendingKeys: [], audit: [], webEnabled: true }); };
  const w = createWebWiring({
    role: 'host', policy: s.policy, setTimer: (fn, ms) => { const h = { fn, ms, unref() {} }; timers.push(h); return h; }, clearTimer: () => {},
    url: 'http://127.0.0.1:1', db: s.db, crypt, getToken: () => 'tok', listUsers: s.service.webUsers.listForSync, clubInfo: () => ({ displayName: 'FC' }), fetchImpl,
  });
  w.start();
  const first = w.runNow();
  const second = w.runNow(); // marks «again»
  await new Promise((r) => setImmediate(r));
  w.stop();
  release();
  await Promise.all([first, second]);
  assert.equal(requests, 2, 'one run (club + users), no second run after stop');
});

test('M6: an upload that dies without a status is explained by a tiny probe: 409 skips, 429 waits, unreachable stays NETWORK', async () => {
  let mode = '409';
  const calls = [];
  const t = await extractsSetup((url, opts) => {
    calls.push({ url, len: opts.headers['content-length'] });
    if (opts.headers['content-length'] !== '1') return Promise.reject(new TypeError('fetch failed')); // the early close
    if (mode === '409') return Promise.resolve(jsonRes(409, { error: 'NOT_ACTIVE' }));
    if (mode === '429') return Promise.resolve(jsonRes(429, { error: 'RATE' }, { 'retry-after': '120' }));
    return Promise.reject(new TypeError('fetch failed'));
  });
  let r = await t.ex.runOnce({ userIds: [t.people[0]] });
  assert.deepEqual(r.skipped, [t.people[0]]);
  assert.deepEqual(r.failed, []);
  assert.equal(calls.length, 2, 'upload + probe');
  assert.equal(t.ex.status().lastError, null);

  mode = '429';
  t.clock.t += 16 * 60 * 1000; // past the skip hold
  r = await t.ex.runOnce({ userIds: [t.people[0]] });
  assert.deepEqual(r.skipped, [t.people[0]]);
  t.clock.t += 60 * 1000;
  const n = calls.length;
  await t.ex.runOnce({ userIds: [t.people[0]] });
  assert.equal(calls.length, n, 'Retry-After is honoured');

  mode = 'down';
  t.clock.t += 3 * 3600 * 1000;
  r = await t.ex.runOnce({ userIds: [t.people[1]] });
  assert.deepEqual(r.failed, [t.people[1]]);
  assert.equal(t.ex.status().lastError, 'NETWORK');
  assert.deepEqual(fs.readdirSync(t.tmp), []);
});

test('M1: a 503 probe answer with Retry-After is honoured (the header is parsed as digits)', async () => {
  const calls = [];
  const t = await extractsSetup((url, opts) => {
    calls.push(opts.headers['content-length']);
    if (opts.headers['content-length'] !== '1') return Promise.reject(new TypeError('fetch failed'));
    return Promise.resolve(jsonRes(503, { error: 'BUSY' }, { 'retry-after': '120' }));
  });
  await t.ex.runOnce({ userIds: [t.people[0]] });
  t.clock.t += 60 * 1000;
  const n = calls.length;
  await t.ex.runOnce({ userIds: [t.people[0]] });
  assert.equal(calls.length, n, 'Retry-After is honoured for a 503 too');
});

// ---------------------------------------------------------------- M2

test('M2: a repeated request id for an invite returns the current link, no second invite, and no secret is stored', async () => {
  const t = await setup();
  const id = t.mk('coach');
  const first = t.call('webUsers.invite', { userId: id }, { rid: 'inv-1' });
  assert.ok(first.ok);
  const again = t.call('webUsers.invite', { userId: id }, { rid: 'inv-1' });
  assert.equal(again.ok, true);
  assert.equal(again.result.link, first.result.link);
  assert.equal(row(t.db, id).reset_count, 1, 'not invited twice');
  assert.equal(acts(t.db, 'web.%').length, 1);
  const secret = first.result.link.split('#')[1];
  assert.ok(!JSON.stringify(t.db.prepare('SELECT * FROM rpc_requests').all()).includes(secret));
});

// ---------------------------------------------------------------- M7

test('M7: the extract key / time settings go when the server confirms a removed row is gone', async () => {
  const t = await setup({ withServer: true });
  const id = t.mk('coach');
  t.call('webUsers.invite', { userId: id });
  t.call('webUsers.remove', { userId: id });
  t.db.prepare("INSERT INTO settings (key, value) VALUES (?, '1'), (?, '2')").run(`web_extract_key_${id}`, `web_extract_at_${id}`);
  await t.sync.syncOnce();
  assert.equal(row(t.db, id), undefined);
  assert.equal(t.db.prepare("SELECT COUNT(*) n FROM settings WHERE key LIKE 'web_extract_%'").get().n, 0);
});

test('restore marker: the bump happens once per marker id even when the start is repeated (crash before the marker is deleted)', async () => {
  const t = await setup();
  const inv = t.mk('inv'); const act = t.mk('act');
  for (const id of [inv, act]) t.call('webUsers.invite', { userId: id });
  t.db.prepare("UPDATE web_users SET state = 'active', pub = 'P', invite_secret = NULL WHERE user_id = ?").run(act);
  t.service.webUsers.afterRestore('marker-1'); // committed, then the app dies before deleting the marker file
  t.service.webUsers.afterRestore('marker-1'); // next start meets the same marker
  assert.deepEqual([inv, act].map((id) => row(t.db, id).reset_count), [1001, 1001]);
  assert.equal(row(t.db, inv).state, 'removed');
  t.service.webUsers.afterRestore('marker-2'); // a later, second restore bumps again
  assert.equal(row(t.db, act).reset_count, 2001);
});

test('currency: the extract meta carries the club currency (default AMD)', async () => {
  const mk = (cur) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-finalfix-cur-'));
    const db = openDatabase(path.join(dir, 'test.db'));
    if (cur) db.prepare("INSERT INTO settings (key, value) VALUES ('currency', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(cur);
    const snapshotPath = path.join(dir, 'snap.db');
    db.exec(`VACUUM INTO '${sqlq(snapshotPath)}'`);
    db.close();
    cleanups.push(() => fs.rmSync(dir, { recursive: true, force: true }));
    return { dir, snapshotPath };
  };
  const { readMeta } = await import('../electron/extractMeta.mjs');
  for (const [cur, want] of [['USD', 'USD'], [null, 'AMD']]) {
    const club = mk(cur);
    const outPath = path.join(club.dir, 'x.sqlite');
    await buildExtract({ snapshotPath: club.snapshotPath, user: { id: 3, username: 'a', full_name: 'a', is_admin: true, perms: [], groups: null }, clubName: 'T', now: new Date(), outPath });
    const x = new DatabaseSync(outPath, { readOnly: true });
    assert.equal(x.prepare("SELECT value FROM meta WHERE key = 'currency'").get().value, want);
    assert.equal(readMeta({ all: (q) => x.prepare(q).all() }).currency, want);
    x.close();
  }
});
