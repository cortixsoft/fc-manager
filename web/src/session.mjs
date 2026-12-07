// The whole web sign-in flow without UI: invite -> enrol -> login (password + authenticator code) -> extract opened
// in memory. Nothing here touches browser storage. Password-derived keys live only between login() and the end of
// code(); after that only the non-extractable private key stays (to fetch a newer extract on «Թարմացնել»).
import { openExtractDb, createWebRpc } from './extractDb.mjs';

const MIN_PASSWORD = 12;
const WARN_MS = 4 * 60 * 1000;
const IDLE_MS = 5 * 60 * 1000;
const REAL_ROUNDS = 600000;
const fail = (code, cause) => Object.assign(new Error(code), { code, cause });
const toErr = (e) => (e && e.code ? e : fail('ERROR', e));

export function createSession({ api, crypto, sqlite, now = () => Date.now(), onState = () => {}, timers }) {
  const rounds = REAL_ROUNDS; // new keys always 600000; also the floor accepted at login
  const t = timers || { setTimeout: (...a) => globalThis.setTimeout(...a), clearTimeout: (...a) => globalThis.clearTimeout(...a) };
  const { b64u } = crypto;
  const rand = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));

  let pending = null;   // between login() and code(): { username, authKey, unlockKey, ticket }
  let signedIn = false; // a server session cookie exists
  let privateKey = null, ownPub = null, adapter = null, webRpc = null, madeAt = null, username = null;
  let lastActive = 0, timer = null, warned = false;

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
  function touch() {
    if (!signedIn) return;
    lastActive = now();
    if (warned) { warned = false; onState('idleCleared'); arm(); }
  }
  const startIdle = () => { lastActive = now(); warned = false; arm(); };

  // Forget everything; `reason`: 'logout' | 'idle' | 'session'.
  async function end(reason, { callServer = true } = {}) {
    t.clearTimeout(timer);
    const was = signedIn;
    signedIn = false; pending = null; privateKey = null; ownPub = null; webRpc = null; madeAt = null; warned = false;
    if (adapter) { try { adapter.close(); } catch { /* already closed */ } adapter = null; }
    if (was && callServer) { try { await api.logout(); } catch { /* the cookie dies by idle anyway */ } }
    onState('loggedOut', { reason });
  }

  // Every call of a signed-in user: a 401 SESSION means the server forgot us.
  async function authed(fn) {
    try { return await fn(); } catch (e) {
      if (e && e.code === 'SESSION') await end('session', { callServer: false });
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
    const kp = await crypto.newKeyPair();
    const lockedPriv = await crypto.lockPrivate(kp.privateKey, unlockKey);
    const pubMac = await crypto.macPub(b64u.decode(secret), kp.pub);
    const res = await api.inviteAccept({
      inviteId, authKey: b64u.encode(authKey), kdf: { salt: b64u.encode(salt), rounds },
      pub: b64u.encode(kp.pub), pubMac: b64u.encode(pubMac), lockedPriv: b64u.encode(lockedPriv),
    });
    return { totpUri: res.totpUri, enrollTicket: res.enrollTicket, username: res.username };
  }
  async function finishEnrol({ enrollTicket, code }) {
    await api.inviteTotp({ enrollTicket, code });
    return { waitingForClub: true };
  }

  // ---- login ----
  async function login({ username: name, password }) {
    pending = null;
    let authKey, unlockKey;
    try {
      const kdf = await checkedKdf(name);
      ({ authKey, unlockKey } = await crypto.deriveKeys(password, kdf.salt, kdf.rounds));
    } catch (e) {
      if (e && e.code === 'BAD_KDF') throw fail('LOGIN_FAILED'); // odd salt / cheap rounds: plain login failure
      throw e;
    }
    const { ticket } = await api.login({ username: name, authKey: b64u.encode(authKey) });
    pending = { username: name, authKey, unlockKey, ticket };
    return { needCode: true };
  }

  // The server uses the ticket up on every attempt. After a wrong code we ask for a fresh ticket with the authKey we
  // still hold (memory only, dropped when this step ends), so the user just retypes the code, not the password.
  async function code(value) {
    if (!pending) throw fail('NO_LOGIN');
    const p = pending;
    try {
      await api.totp({ ticket: p.ticket, code: value });
    } catch (e) {
      if (e.code === 'LOGIN_FAILED') {
        try { p.ticket = (await api.login({ username: p.username, authKey: b64u.encode(p.authKey) })).ticket; }
        catch (e2) { pending = null; throw toErr(e2); }
      } else pending = null;
      throw e;
    }
    signedIn = true;
    startIdle();
    const unlockKey = p.unlockKey;
    pending = null; // authKey and unlockKey: gone after this function's last use of unlockKey
    return authed(() => afterTotp(unlockKey));
  }

  async function afterTotp(unlockKey) {
    const me = await api.me();
    username = me.username;
    if (me.state !== 'active') return { state: 'waiting' }; // the club's PC has not confirmed the key yet
    const key = await api.key();
    try {
      privateKey = await crypto.unlockPrivate(b64u.decode(key.lockedPriv), unlockKey);
    } catch {
      await end('logout');
      throw fail('LOGIN_FAILED'); // same words as a wrong password
    }
    ownPub = b64u.decode(key.pub);
    if (!me.extract) return { state: 'noExtract' };
    await openLatest();
    return { state: 'ready' };
  }

  async function openLatest() {
    const f = await api.extract();
    try {
      const dk = await crypto.unwrapDataKey(f.wrappedDk, privateKey, ownPub);
      const plain = await crypto.openExtract(f.bytes, dk, { wrappedDk: f.wrappedDk, ownPub });
      const sqlite3 = await (typeof sqlite === 'function' ? sqlite() : sqlite);
      const next = openExtractDb(sqlite3, plain);
      if (adapter) adapter.close();
      adapter = next;
      webRpc = createWebRpc(adapter);
      madeAt = f.madeAt;
    } catch (e) {
      throw fail('EXTRACT_BAD', e); // never partial data: the old one (if any) stays untouched
    }
  }

  // «Թարմացնել»: me() first, the file only when the club made a newer one.
  async function refresh() {
    if (!signedIn) throw fail('SESSION');
    return authed(async () => {
      const me = await api.me();
      if (me.state !== 'active') return { state: 'waiting', changed: false };
      if (!privateKey) throw fail('RELOGIN'); // we signed in while the key was pending; a new login unlocks it
      if (!me.extract) return { state: 'noExtract', changed: false };
      if (adapter && String(me.extract.madeAt) === String(madeAt)) return { state: 'ready', changed: false };
      await openLatest();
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
      const lockedPriv = await rewrap(b64u.decode(key.lockedPriv), old.unlockKey, newPassword);
      await api.password({
        oldAuthKey: b64u.encode(old.authKey), authKey: b64u.encode(lockedPriv.authKey),
        kdf: { salt: b64u.encode(lockedPriv.salt), rounds }, lockedPriv: b64u.encode(lockedPriv.locked),
      });
      return { ok: true };
    });
  }

  // The unlocked key in memory is non-extractable, so re-lock the stored ciphertext itself: decrypt with the old
  // unlock key, encrypt with the new one (same layout as crypto.lockPrivate: nonce(12) || AES-GCM ct+tag).
  async function rewrap(locked, oldUnlockKey, newPassword) {
    const subtle = globalThis.crypto.subtle;
    let pkcs8;
    try { pkcs8 = await subtle.decrypt({ name: 'AES-GCM', iv: locked.subarray(0, 12) }, oldUnlockKey, locked.subarray(12)); }
    catch { throw fail('PASSWORD'); } // wrong old password: same code the server uses
    const salt = rand(16);
    const { authKey, unlockKey } = await crypto.deriveKeys(newPassword, salt, rounds);
    const nonce = rand(12);
    const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv: nonce }, unlockKey, pkcs8));
    const out = new Uint8Array(12 + ct.length);
    out.set(nonce, 0); out.set(ct, 12);
    return { locked: out, authKey, salt };
  }

  const logout = () => end('logout');

  return { acceptInvite, finishEnrol, login, code, rpc, refresh, changePassword, touch, logout, get username() { return username; }, get meta() { return webRpc && webRpc.meta; } };
}
