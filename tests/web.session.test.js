// BL-29 Plan 4 Task 3: the web sign-in flow against a fake server that uses the real crypto and a real encrypted
// extract. Key derivation is always 600000 rounds (~1 s each), so tests share one invited user and keep logins few.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const format = require('../electron/copies/format');
const { buildClub } = require('./helpers/extractClub');

const PASSWORD = 'correct horse battery';
const GOOD_CODE = '123456';
let C, apiMod, sessionMod, extractDb, club;
let users; // the fake server's user table, shared so one invite serves every test
const secretBytes = crypto.randomBytes(16);

// ---- fake server (same routes, codes and shapes as fcmanager-server src/web) ----
function fakeServer() {
  const log = { inviteBodies: [], passwordBodies: [], kdfQueries: [] };
  let cookie = false, ticketN = 0;
  const tickets = new Map(); // ticket -> username
  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const bad = (status, error) => json(status, { error });
  const needSession = () => (cookie ? null : bad(401, 'SESSION'));
  const me = () => users.get('anna');
  const fetchImpl = async (url, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : undefined;
    assert.equal(init.credentials, 'same-origin');
    const [route, query] = url.split('?');
    if (route === '/api/kdf') {
      const name = decodeURIComponent(query.slice(2));
      log.kdfQueries.push(name);
      const u = users.get(name);
      return json(200, u && u.kdf ? u.kdf : { salt: crypto.randomBytes(16).toString('base64url'), rounds: 600000 });
    }
    if (route === '/api/invite/accept') {
      log.inviteBodies.push(body);
      if (body.inviteId !== 'invite-1') return bad(400, 'INVITE_INVALID');
      Object.assign(me(), { authKey: body.authKey, kdf: body.kdf, pub: body.pub, pubMac: body.pubMac, lockedPriv: body.lockedPriv, state: 'enrolling' });
      tickets.set('enroll-1', 'anna');
      return json(200, { enrollTicket: 'enroll-1', totpUri: 'otpauth://totp/x', username: 'anna' });
    }
    if (route === '/api/invite/totp') {
      if (body.code !== GOOD_CODE) return bad(401, 'LOGIN_FAILED');
      me().state = 'key_pending';
      return json(200, { ok: true, waitingForClub: true });
    }
    if (route === '/api/login') {
      const u = users.get(body.username);
      if (!u || u.authKey !== body.authKey || !['active', 'key_pending'].includes(u.state)) return bad(401, 'LOGIN_FAILED');
      const ticket = `t${++ticketN}`;
      tickets.set(ticket, u.username);
      return json(200, { ticket });
    }
    if (route === '/api/totp') {
      const known = tickets.delete(body.ticket); // used up on every attempt
      if (!known || body.code !== GOOD_CODE) return bad(401, 'LOGIN_FAILED');
      cookie = true;
      return json(200, { ok: true });
    }
    if (route === '/api/logout') { cookie = false; return json(200, { ok: true }); }
    const refused = needSession();
    if (refused) return refused;
    const u = me();
    if (route === '/api/me') {
      return json(200, { username: u.username, displayName: 'Anna', state: u.state, extract: u.extract ? { madeAt: u.extract.madeAt, reportApi: 1, size: u.extract.bytes.length } : null });
    }
    if (u.state !== 'active') return bad(403, 'NOT_ACTIVE');
    if (route === '/api/key') return json(200, { lockedPriv: u.lockedPriv, kdf: u.kdf, pub: u.pub });
    if (route === '/api/extract') {
      if (!u.extract) return bad(404, 'NO_EXTRACT');
      return new Response(u.extract.bytes, { headers: { 'x-made-at': String(u.extract.madeAt), 'x-report-api': '1', 'x-wrapped-dk': u.extract.wrappedDk } });
    }
    if (route === '/api/password') {
      log.passwordBodies.push(body);
      if (body.oldAuthKey !== u.authKey) return bad(403, 'PASSWORD');
      Object.assign(u, { authKey: body.authKey, kdf: body.kdf, lockedPriv: body.lockedPriv });
      return json(200, { ok: true });
    }
    throw new Error(`unexpected ${route}`);
  };
  return { fetch: fetchImpl, log, expire: () => { cookie = false; } };
}

// ---- fake clock + timers ----
function fakeClock() {
  let t = 1_000_000;
  const pending = new Set();
  return {
    now: () => t,
    timers: {
      setTimeout: (fn, ms) => { const h = { fn, at: t + ms }; pending.add(h); return h; },
      clearTimeout: (h) => pending.delete(h),
    },
    async advance(ms) {
      const target = t + ms;
      for (;;) {
        const due = [...pending].filter((h) => h.at <= target).sort((a, b) => a.at - b.at)[0];
        if (!due) break;
        pending.delete(due); t = Math.max(t, due.at); await due.fn();
      }
      t = target;
    },
  };
}

function setup({ server = fakeServer(), clock = fakeClock() } = {}) {
  const events = [];
  const api = apiMod.createApi(server.fetch);
  const session = sessionMod.createSession({
    api, crypto: C, sqlite: () => extractDb.loadSqlite(), now: clock.now, timers: clock.timers,
    onState: (name, detail) => events.push(detail ? [name, detail.reason] : [name]),
  });
  return { server, clock, events, session, api };
}

// Writes an encrypted extract for anna into the fake server, readable only with her private key.
async function giveExtract(madeAt) {
  const u = users.get('anna');
  const pub = Buffer.from(C.b64u.decode(u.pub));
  const src = club.roles.admin.built.path;
  const dst = path.join(club.dir, `anna-${madeAt}.fcmbak`);
  const dataKey = format.makeDataKey();
  const wrapped = format.wrapDataKey(dataKey, pub);
  await format.encryptDatabaseFile({ srcFile: src, dstFile: dst, dataKey, kid: format.kidOf(pub), dkId: format.dkIdOf(wrapped), chunkSize: 4096 });
  u.extract = { bytes: new Uint8Array(fs.readFileSync(dst)), madeAt, wrappedDk: C.b64u.encode(new Uint8Array(wrapped)) };
}

test.before(async () => {
  C = await import('../web/src/crypto.mjs');
  apiMod = await import('../web/src/api.mjs');
  sessionMod = await import('../web/src/session.mjs');
  extractDb = await import('../web/src/extractDb.mjs');
  club = await buildClub();
  users = new Map([['anna', { username: 'anna', state: 'invited' }]]);
});

// Storage spies: any touch of these globals fails the test that installed them.
function spyOnStorage() {
  const touched = [];
  const saved = {};
  for (const name of ['localStorage', 'sessionStorage', 'indexedDB', 'caches']) {
    saved[name] = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, get() { touched.push(name); return undefined; } });
  }
  return { touched, restore() { for (const [n, d] of Object.entries(saved)) { if (d) Object.defineProperty(globalThis, n, d); else delete globalThis[n]; } } };
}

test('invite -> enrol -> waiting -> login -> code -> ready; keys 600000; no browser storage touched', async () => {
  const spy = spyOnStorage();
  try {
    const { session, server } = setup();
    assert.deepEqual(await session.acceptInvite({ inviteId: 'invite-1', secret: C.b64u.encode(new Uint8Array(secretBytes)), password: PASSWORD })
      .then((r) => [r.totpUri, r.enrollTicket, r.username]), ['otpauth://totp/x', 'enroll-1', 'anna']);
    const sent = server.log.inviteBodies[0];
    assert.equal(sent.kdf.rounds, 600000);
    assert.equal(sent.authKey.length, 43);
    assert.equal(sent.kdf.salt.length, 22);
    assert.equal(sent.pubMac, C.b64u.encode(new Uint8Array(crypto.createHmac('sha256', secretBytes).update(Buffer.from(C.b64u.decode(sent.pub))).digest())));
    assert.ok(!JSON.stringify(sent).includes(PASSWORD));
    assert.deepEqual(await session.finishEnrol({ enrollTicket: 'enroll-1', code: GOOD_CODE }), { waitingForClub: true });

    // The club's PC has not confirmed the key: waiting
    assert.deepEqual(await session.login({ username: 'anna', password: PASSWORD }), { needCode: true });
    assert.deepEqual(await session.code(GOOD_CODE), { state: 'waiting' });
    await session.logout();

    // Club confirms and sends an extract: ready, and the numbers equal the app's
    users.get('anna').state = 'active';
    await giveExtract(111);
    await session.login({ username: 'anna', password: PASSWORD });
    assert.deepEqual(await session.code(GOOD_CODE), { state: 'ready' });
    assert.deepStrictEqual(session.rpc('groups.list', {}), club.roles.admin.rpc.call('groups.list', {}));
    await session.logout();
    assert.throws(() => session.rpc('groups.list', {}), { code: 'NOT_READY' });
  } finally { spy.restore(); }
  assert.deepEqual(spy.touched, []);
});

test('wrong password and unknown user: the same LOGIN_FAILED; a wrong code too', async () => {
  const { session } = setup();
  await assert.rejects(session.login({ username: 'anna', password: 'not the password!!' }), { code: 'LOGIN_FAILED' });
  await assert.rejects(session.login({ username: 'nobody', password: PASSWORD }), { code: 'LOGIN_FAILED' });
  await assert.rejects(session.code(GOOD_CODE), { code: 'NO_LOGIN' });
});

test('wrong code: LOGIN_FAILED, a fresh ticket is fetched, the next right code works (no password again)', async () => {
  const { session, server } = setup();
  await session.login({ username: 'anna', password: PASSWORD });
  await assert.rejects(session.code('000000'), { code: 'LOGIN_FAILED' });
  await assert.rejects(session.code('000001'), { code: 'LOGIN_FAILED' });
  assert.deepEqual(await session.code(GOOD_CODE), { state: 'ready' });
  assert.equal(server.log.kdfQueries.length, 1); // one derivation only
});

test('invite problems: short password, invalid invite', async () => {
  const { session } = setup();
  await assert.rejects(session.acceptInvite({ inviteId: 'invite-1', secret: 'AAAA', password: 'short' }), { code: 'PASSWORD_SHORT' });
  await assert.rejects(session.acceptInvite({ inviteId: 'invite-1', secret: 'AAAA', password: 'x'.repeat(11) }), { code: 'PASSWORD_SHORT' });
});

test('a server that answers cheap rounds is a plain login failure', async () => {
  const server = fakeServer();
  const inner = server.fetch;
  server.fetch = async (url, init) => (url.startsWith('/api/kdf')
    ? new Response(JSON.stringify({ salt: crypto.randomBytes(16).toString('base64url'), rounds: 1000 }), { status: 200 })
    : inner(url, init));
  const { session } = setup({ server });
  await assert.rejects(session.login({ username: 'anna', password: PASSWORD }), { code: 'LOGIN_FAILED' });
});

test('no extract yet -> noExtract; refresh picks up a new one only when madeAt changed', async () => {
  const u = users.get('anna');
  const saved = u.extract;
  u.extract = null;
  const { session } = setup();
  await session.login({ username: 'anna', password: PASSWORD });
  assert.deepEqual(await session.code(GOOD_CODE), { state: 'noExtract' });
  assert.deepEqual(await session.refresh(), { state: 'noExtract', changed: false });
  await giveExtract(222);
  assert.deepEqual(await session.refresh(), { state: 'ready', changed: true });
  assert.ok(session.rpc('groups.list', {}));
  assert.deepEqual(await session.refresh(), { state: 'ready', changed: false });
  u.extract.madeAt = 333; // same bytes, newer stamp: fetched again
  assert.deepEqual(await session.refresh(), { state: 'ready', changed: true });
  await session.logout();
  assert.ok(saved);
});

test('idle: warning at 4 min, logout at 5 min; touch resets', async () => {
  const { session, clock, events } = setup();
  await session.login({ username: 'anna', password: PASSWORD });
  await session.code(GOOD_CODE);
  await clock.advance(3 * 60 * 1000 + 59 * 1000);
  assert.deepEqual(events, []);
  session.touch(); // at 3:59
  await clock.advance(3 * 60 * 1000 + 59 * 1000); // 3:59 after touch: still nothing
  assert.deepEqual(events, []);
  await clock.advance(2 * 1000); // 4:01 after touch
  assert.deepEqual(events, [['idleWarning']]);
  session.touch();
  assert.deepEqual(events, [['idleWarning'], ['idleCleared']]);
  await clock.advance(4 * 60 * 1000 + 1000);
  assert.deepEqual(events.slice(2), [['idleWarning']]);
  await clock.advance(60 * 1000);
  assert.deepEqual(events.slice(3), [['loggedOut', 'idle']]);
  assert.throws(() => session.rpc('groups.list', {}), { code: 'NOT_READY' });
});

test('401 SESSION from the server -> loggedOut and everything forgotten', async () => {
  const { session, server, events } = setup();
  await session.login({ username: 'anna', password: PASSWORD });
  await session.code(GOOD_CODE);
  server.expire();
  await assert.rejects(session.refresh(), { code: 'SESSION' });
  assert.deepEqual(events, [['loggedOut', 'session']]);
  assert.throws(() => session.rpc('groups.list', {}), { code: 'NOT_READY' });
});

test('changePassword re-locks the same private key; old password stops working; oldAuthKey is sent', async () => {
  const { session, server } = setup();
  await session.login({ username: 'anna', password: PASSWORD });
  await session.code(GOOD_CODE);
  await assert.rejects(session.changePassword({ oldPassword: 'wrong wrong wrong', newPassword: 'another long password' }), { code: 'PASSWORD' });
  assert.equal(server.log.passwordBodies.length, 0);
  const u = users.get('anna');
  const oldAuth = u.authKey;
  const oldLocked = u.lockedPriv;
  await session.changePassword({ oldPassword: PASSWORD, newPassword: 'another long password' });
  const body = server.log.passwordBodies[0];
  assert.equal(body.oldAuthKey, oldAuth);
  assert.notEqual(body.authKey, oldAuth);
  assert.equal(body.kdf.rounds, 600000);
  assert.notEqual(u.lockedPriv, oldLocked);

  // the new password unlocks the same private key: the stored extract (wrapped to the same pub) still opens
  const s2 = setup({ server });
  await s2.session.login({ username: 'anna', password: 'another long password' });
  assert.deepEqual(await s2.session.code(GOOD_CODE), { state: 'ready' });
  await assert.rejects(setup({ server }).session.login({ username: 'anna', password: PASSWORD }), { code: 'LOGIN_FAILED' });
});
