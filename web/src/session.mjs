// The whole web sign-in flow without UI: invite -> enrol -> login (password + authenticator code) -> extract opened
// in memory. Nothing here touches browser storage. Password-derived keys live only between login() and the end of
// code() (at most 5 min); after that only the non-extractable private key stays (to fetch a newer extract on
// «Թարմացնել»). Every async step checks a generation number, so a logout / idle end during a download wins.
import { openExtractDb, createWebRpc } from './extractDb.mjs';
import { REPORT_API } from '../../electron/reportQueries.mjs';

const MIN_PASSWORD = 12;
const WARN_MS = 4 * 60 * 1000;
const IDLE_MS = 5 * 60 * 1000;
const PENDING_MS = 5 * 60 * 1000;  // password keys wait this long for the authenticator code
const KEEPALIVE_MS = 60 * 1000;    // the server's idle timer is moved by calls: user activity pings at most this often
const REAL_ROUNDS = 600000;
const INVITE_PASSTHROUGH = new Set(['INVITE_INVALID', 'NETWORK', 'LOCKED', 'RATE_LIMIT']);
const fail = (code, cause) => Object.assign(new Error(code), { code, cause });
const toErr = (e) => (e && e.code ? e : fail('ERROR', e));
const zero = (b) => { if (b && b.fill) b.fill(0); };

export function createSession({ api, crypto, sqlite, now = () => Date.now(), onState = () => {}, timers }) {
  const rounds = REAL_ROUNDS; // new keys always 600000; also the floor accepted at login
  const t = timers || { setTimeout: (...a) => globalThis.setTimeout(...a), clearTimeout: (...a) => globalThis.clearTimeout(...a) };
  const { b64u } = crypto;
  const rand = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));

  let gen = 0;          // bumped by end(): work started before it must not touch state afterwards
  let pending = null;   // between login() and code(): { username, authKey, unlockKey, ticket, expiresAt }
  let pendTimer = null, expired = false, inflight = null;
  let signedIn = false; // a server session cookie exists
  let privateKey = null, ownPub = null, adapter = null, webRpc = null, madeAt = null, username = null;
  let lastActive = 0, lastServer = 0, timer = null, warned = false, pinging = false;

  const guard = (g) => { if (g !== gen) throw fail('SESSION'); };

  // ---- the password-step keys ----
  function dropPending() {
    t.clearTimeout(pendTimer);
    if (pending) zero(pending.authKey);
    pending = null;
  }

  // ---- idle: one timer that sleeps until the next deadline (no polling) ----
  function arm() {
    t.clearTimeout(timer);
    const idle = now() - lastActive;
    const next = idle >= WARN_MS ? IDLE_MS - idle : WARN_MS - idle;
    timer = t.setTimeout(check, Math.max(next, 0));
  }
  function check() {
    const idle = now() - lastActive;
    if (idle >= IDLE_MS) return end('idle');
    if (idle >= WARN_MS && !warned) { warned = true; onState('idleWarning'); }
    return arm();
  }
  // User activity. It also keeps the server session alive (its own idle timer moves only on calls), but only from
  // here, never from a timer, and at most once a minute.
  function touch() {
    if (!signedIn) return;
    lastActive = now();
    if (warned) { warned = false; onState('idleCleared'); arm(); }
    if (!pinging && now() - lastServer >= KEEPALIVE_MS) {
      pinging = true;
      authed(() => api.me()).catch(() => {}).finally(() => { pinging = false; });
    }
  }
  const startIdle = () => { lastActive = now(); lastServer = now(); warned = false; arm(); };

  // Forget everything; `reason`: 'logout' | 'idle' | 'session'.
  // The server call is fired, not awaited: the screen must leave at once, the cookie dies by idle anyway.
  async function end(reason, { callServer = true, code } = {}) {
    gen += 1;
    t.clearTimeout(timer);
    const was = signedIn;
    dropPending();
    expired = false;
    signedIn = false; privateKey = null; ownPub = null; webRpc = null; madeAt = null; warned = false;
    if (adapter) { try { adapter.close(); } catch { /* already closed */ } adapter = null; }
    if (was && callServer) { try { Promise.resolve(api.logout()).catch(() => {}); } catch { /* ignored */ } }
    onState('loggedOut', { reason, code });
  }

  // Every call of a signed-in user: a 401 SESSION means the server forgot us (unless we already ended ourselves).
  async function authed(fn) {
    const g = gen;
    try {
      const out = await fn();
      if (g === gen) lastServer = now();
      return out;
    } catch (e) {
      if (e && e.code === 'SESSION' && g === gen) await end('session', { callServer: false });
      throw e;
    }
  }

  async function checkedKdf(name) {
    const k = await api.kdf(name);
    if (!(k.rounds >= rounds)) throw fail('BAD_KDF'); // a server must not talk us into a cheap hash
    return { salt: b64u.decode(k.salt), rounds: k.rounds };
  }

  // ---- invite ----
  async function acceptInvite({ inviteId, secret, password }) {
    if (typeof password !== 'string' || [...password].length < MIN_PASSWORD) throw fail('PASSWORD_SHORT');
    const salt = rand(16);
    const { authKey, unlockKey } = await crypto.deriveKeys(password, salt, rounds);
    try {
      const kp = await crypto.newKeyPair();
      const lockedPriv = await crypto.lockPrivate(kp.privateKey, unlockKey);
      const pubMac = await crypto.macPub(b64u.decode(secret), kp.pub);
      const res = await api.inviteAccept({
        inviteId, authKey: b64u.encode(authKey), kdf: { salt: b64u.encode(salt), rounds },
        pub: b64u.encode(kp.pub), pubMac: b64u.encode(pubMac), lockedPriv: b64u.encode(lockedPriv),
      });
      return { totpUri: res.totpUri, enrollTicket: res.enrollTicket, username: res.username };
    } catch (e) {
      // Bad request, unknown codes: one generic error; an invalid invite stays distinct (own screen text).
      if (e && e.name === 'ApiError' && !INVITE_PASSTHROUGH.has(e.code)) throw fail('UNEXPECTED', e);
      throw e;
    } finally { zero(authKey); }
  }
  async function finishEnrol({ enrollTicket, code }) {
    await api.inviteTotp({ enrollTicket, code });
    return { waitingForClub: true };
  }

  // ---- login ----
  async function login({ username: name, password }) {
    const g = gen;
    dropPending();
    expired = false;
    let authKey, unlockKey;
    try {
      const kdf = await checkedKdf(name);
      guard(g);
      ({ authKey, unlockKey } = await crypto.deriveKeys(password, kdf.salt, kdf.rounds));
    } catch (e) {
      if (e && e.code === 'BAD_KDF') throw fail('LOGIN_FAILED'); // odd salt / cheap rounds: plain login failure
      throw e;
    }
    let ticket;
    try {
      guard(g);
      ({ ticket } = await api.login({ username: name, authKey: b64u.encode(authKey) }));
      guard(g);
    } catch (e) { zero(authKey); throw e; }
    pending = { username: name, authKey, unlockKey, ticket, expiresAt: now() + PENDING_MS };
    pendTimer = t.setTimeout(() => { dropPending(); expired = true; }, PENDING_MS);
    return { needCode: true };
  }

  // One call at a time: a double click must not send a second /api/totp (the ticket is single use).
  function code(value) {
    if (!inflight) inflight = runCode(value).finally(() => { inflight = null; });
    return inflight;
  }

  // The server uses the ticket up on every attempt. After a wrong code we ask for a fresh ticket with the authKey we
  // still hold (memory only, wiped when this step ends or after 5 min), so the user retypes only the code.
  async function runCode(value) {
    if (pending && now() >= pending.expiresAt) { dropPending(); expired = true; }
    if (!pending) throw fail(expired ? 'CODE_EXPIRED' : 'NO_LOGIN');
    const g = gen;
    const p = pending;
    try {
      await api.totp({ ticket: p.ticket, code: value });
    } catch (e) {
      if (g !== gen) throw fail('SESSION');
      if (e.code === 'LOGIN_FAILED') {
        try {
          p.ticket = (await api.login({ username: p.username, authKey: b64u.encode(p.authKey) })).ticket;
          guard(g);
        } catch (e2) { dropPending(); throw toErr(e2); }
      } else dropPending();
      throw e;
    }
    if (g !== gen) { api.logout().catch(() => {}); throw fail('SESSION'); } // ended while the code was checked
    signedIn = true;
    startIdle();
    const unlockKey = p.unlockKey;
    dropPending(); // authKey wiped; unlockKey (non-extractable) is used once below and then unreachable
    try {
      return await authed(() => afterTotp(unlockKey, g));
    } catch (e) {
      // Signed in at the server but the data could not be opened: end it all; the page shows the error on the login form.
      const err = toErr(e);
      if (g === gen && err.code !== 'SESSION') await end('failed', { code: err.code });
      throw err;
    }
  }

  async function afterTotp(unlockKey, g) {
    const me = await api.me();
    guard(g);
    username = me.username;
    if (me.state !== 'active') return { state: 'waiting' }; // the club's PC has not confirmed the key yet
    const key = await api.key();
    guard(g);
    let priv;
    try {
      priv = await crypto.unlockPrivate(b64u.decode(key.lockedPriv), unlockKey);
    } catch {
      throw fail('LOGIN_FAILED'); // same words as a wrong password; runCode ends the session
    }
    guard(g);
    privateKey = priv;
    ownPub = b64u.decode(key.pub);
    if (!me.extract) return { state: 'noExtract' };
    await openLatest(g);
    return { state: 'ready' };
  }

  async function openLatest(g) {
    const f = await api.extract();
    guard(g);
    // An extract made for another report API would show wrong numbers or fail oddly: refuse before opening anything.
    if (f.reportApi !== REPORT_API) throw fail('EXTRACT_OLD_API');
    let next = null, rpcNext = null;
    try {
      const dk = await crypto.unwrapDataKey(f.wrappedDk, privateKey, ownPub);
      guard(g);
      const plain = await crypto.openExtract(f.bytes, dk, { wrappedDk: f.wrappedDk, ownPub });
      zero(dk);
      guard(g);
      const sqlite3 = await (typeof sqlite === 'function' ? sqlite() : sqlite);
      guard(g);
      next = openExtractDb(sqlite3, plain);
      guard(g); // ended while sqlite opened: the new adapter must not outlive the session
      rpcNext = createWebRpc(next);
      if (rpcNext.meta.reportApi !== REPORT_API) throw fail('EXTRACT_OLD_API'); // the header lied: the file decides
    } catch (e) {
      if (next) { try { next.close(); } catch { /* closed */ } }
      if (e && e.code === 'SESSION' && g !== gen) throw e;
      if (e && (e.code === 'EXTRACT_OLD_API' || e.code === 'PAGE_OUTDATED')) throw e;
      throw fail('EXTRACT_BAD', e); // never partial data: the old one (if any) stays untouched
    }
    if (adapter) adapter.close();
    adapter = next;
    webRpc = rpcNext;
    madeAt = f.madeAt;
  }

  // «Թարմացնել»: me() first, the file only when the club made a newer one.
  async function refresh() {
    if (!signedIn) throw fail('SESSION');
    const g = gen;
    return authed(async () => {
      const me = await api.me();
      guard(g);
      if (me.state !== 'active') return { state: 'waiting', changed: false };
      if (!privateKey) throw fail('RELOGIN'); // we signed in while the key was pending; a new login unlocks it
      if (!me.extract) return { state: 'noExtract', changed: false };
      if (adapter && String(me.extract.madeAt) === String(madeAt)) return { state: 'ready', changed: false };
      await openLatest(g);
      return { state: 'ready', changed: true };
    });
  }

  function rpc(method, params) {
    if (!webRpc) throw fail('NOT_READY');
    return webRpc.call(method, params);
  }

  // ---- change password: same private key, locked again under the new password ----
  async function changePassword({ oldPassword, newPassword }) {
    if (typeof newPassword !== 'string' || [...newPassword].length < MIN_PASSWORD) throw fail('PASSWORD_SHORT');
    return authed(async () => {
      const key = await api.key();
      const oldKdf = { salt: b64u.decode(key.kdf.salt), rounds: key.kdf.rounds };
      const old = await crypto.deriveKeys(oldPassword, oldKdf.salt, oldKdf.rounds);
      let fresh = null;
      try {
        fresh = await rewrap(b64u.decode(key.lockedPriv), old.unlockKey, newPassword);
        await api.password({
          oldAuthKey: b64u.encode(old.authKey), authKey: b64u.encode(fresh.authKey),
          kdf: { salt: b64u.encode(fresh.salt), rounds }, lockedPriv: b64u.encode(fresh.locked),
        });
      } finally { zero(old.authKey); if (fresh) zero(fresh.authKey); }
      return { ok: true };
    });
  }

  // The unlocked key in memory is non-extractable, so re-lock the stored ciphertext itself: decrypt with the old
  // unlock key, encrypt with the new one (same layout as crypto.lockPrivate: nonce(12) || AES-GCM ct+tag).
  async function rewrap(locked, oldUnlockKey, newPassword) {
    const subtle = globalThis.crypto.subtle;
    let pkcs8;
    try { pkcs8 = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: locked.subarray(0, 12) }, oldUnlockKey, locked.subarray(12))); }
    catch { throw fail('PASSWORD'); } // wrong old password: same code the server uses
    const salt = rand(16);
    try {
      const { authKey, unlockKey } = await crypto.deriveKeys(newPassword, salt, rounds);
      const nonce = rand(12);
      const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv: nonce }, unlockKey, pkcs8));
      const out = new Uint8Array(12 + ct.length);
      out.set(nonce, 0); out.set(ct, 12);
      return { locked: out, authKey, salt };
    } finally { zero(pkcs8); }
  }

  const logout = () => end('logout');

  return { acceptInvite, finishEnrol, login, code, rpc, refresh, changePassword, touch, logout, get username() { return username; }, get meta() { return webRpc && webRpc.meta; } };
}
