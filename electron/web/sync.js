// Sync with the server for the web reports (main computer only): sends club info and the user list, decides
// the keys web users made in their browser, imports the server's audit feed into the activity log.
// Rules: never throws; the server never sees a secret (only a yes/no on the key); nothing secret is logged;
// local changes that belong together (audit rows + cursor, key decision + its log line) are ONE transaction;
// failures wait 1 / 5 / 15 / 60 min (a clock that jumps back cannot freeze or storm the requests).
const crypto = require('crypto');

const BACKOFF_MS = [60, 300, 900, 3600].map((s) => s * 1000);
const MAX_RETRY_AFTER_MS = 3600 * 1000;
const DEFAULT_QUIET_MS = 5 * 60 * 1000; // 429 without Retry-After
const MIN_QUIET_MS = 30 * 1000;
const TIMEOUT_MS = 30 * 1000;
const MAX_REPLY_BYTES = 1024 * 1024;
const MAX_LOGO_BYTES = 100 * 1024;
const MAX_ROUNDS = 5; // pages of audit per sync (the server sends 500 at a time)
const MIN_AT = Date.UTC(2020, 0, 1);
const MAX_AT = Date.UTC(2100, 0, 1);
// Not imported: one line per extract upload would flood the log (every 12 h per user), and the app writes its own
// «key confirmed / refused» line (recordDecision). The cursor still moves past them.
const SKIP_KINDS = new Set(['extract_received', 'extract_fetched', 'key_ok', 'key_refused']);
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// Outcome of a request that is not a plain success. kind: fail (ladder) | quiet (wait, no ladder) | off (web off).
class Stop extends Error {
  constructor(kind, code, waitMs = 0) {
    super(code || kind);
    this.kind = kind;
    this.code = code || null;
    this.waitMs = waitMs;
  }
}

// Strict base64url (no padding, canonical) -> Buffer, or null.
function fromB64url(s) {
  if (typeof s !== 'string' || !/^[A-Za-z0-9_-]+$/.test(s)) return null;
  const b = Buffer.from(s, 'base64url');
  return b.toString('base64url') === s ? b : null;
}

// pubMac must equal HMAC-SHA256(key = invite secret bytes, data = pub bytes); constant-time compare.
function macOk(secretB64, pub, pubMac) {
  const key = fromB64url(secretB64);
  const pubBytes = fromB64url(pub);
  const got = fromB64url(pubMac);
  if (!key || !pubBytes || !got) return false;
  const want = crypto.createHmac('sha256', key).update(pubBytes).digest();
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

const safeKind = (k) => String(k ?? '').toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 40) || 'unknown';
const safeText = (v, n) => (v == null ? null : String(v).replace(/[\u0000-\u001f]/g, ' ').slice(0, n));
// The IP lives only in meta (the dashboard shows `details` to everyone who sees the activity; webExtract drops meta.ip
// for non-admins).
const metaText = (m, ip) => {
  const base = m != null && typeof m === 'object' && !Array.isArray(m) ? m : {};
  const withIp = ip ? { ...base, ip } : base;
  if (!Object.keys(withIp).length) return null;
  const s = JSON.stringify(withIp);
  if (s.length <= 2000) return s;
  return ip ? JSON.stringify({ ip }) : null; // a huge meta is dropped, the IP stays
};

function createWebSync({ url, db, listUsers, crypt, policy, getToken, clubInfo, fetchImpl = fetch, now = () => Date.now(), onActivated = () => {}, log = () => {} }) {
  const base = String(url || '').replace(/\/+$/, '');
  let failures = 0;
  let holdFrom = 0;
  let holdUntil = 0;
  let running = null;
  const st = { online: null, lastSyncAt: null, lastError: null };

  const one = (sql, ...a) => db.prepare(sql).get(...a);
  const run = (sql, ...a) => db.prepare(sql).run(...a);
  const setting = (key) => one('SELECT value FROM settings WHERE key = ?', key)?.value;
  const putSetting = (key, value) => run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, String(value));

  function atomically(fn) {
    if (db.isTransaction) return fn();
    db.exec('BEGIN IMMEDIATE');
    try {
      const out = fn();
      db.exec('COMMIT');
      return out;
    } catch (err) {
      try { db.exec('ROLLBACK'); } catch {}
      throw err;
    }
  }

  async function send(path, body, token) {
    try {
      const res = await fetchImpl(base + path, {
        method: 'PUT',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
        redirect: 'error',
      });
      const text = (await res.text()).slice(0, MAX_REPLY_BYTES);
      let json = null;
      try { json = text ? JSON.parse(text) : null; } catch {}
      let retryAfterMs = 0;
      const ra = res.headers && res.headers.get && res.headers.get('retry-after');
      if (ra && /^\d{1,6}$/.test(ra.trim())) retryAfterMs = Math.min(Number(ra) * 1000, MAX_RETRY_AFTER_MS);
      st.online = true;
      return { status: res.status, json, retryAfterMs };
    } catch {
      st.online = false;
      throw new Stop('fail', 'NETWORK');
    }
  }

  const errCode = (r) => (r.json && typeof r.json.error === 'string' ? r.json.error.slice(0, 40) : '');

  // The statuses every call treats the same way.
  function refusal(r) {
    if (r.status === 403 && errCode(r) === 'WEB_OFF') return new Stop('off');
    if (r.status === 404) return new Stop('off'); // a server without a web domain has no /v1/web routes
    if (r.status === 403) return new Stop('fail', 'NOT_ACTIVE_HOST');
    if (r.status === 429) return new Stop('quiet', 'RATE', r.retryAfterMs || DEFAULT_QUIET_MS);
    if (r.status === 503 && r.retryAfterMs) return new Stop('quiet', 'BUSY', r.retryAfterMs);
    if (r.status === 401) return new Stop('fail', 'AUTH');
    if (r.status === 400) return new Stop('fail', 'REJECTED');
    return new Stop('fail', `HTTP ${r.status}`);
  }

  // ---- 1. club info (only when it changed since the last success)
  function clubBody() {
    const info = clubInfo() || {};
    const png = Buffer.isBuffer(info.logoPng) && info.logoPng.length <= MAX_LOGO_BYTES && info.logoPng.length >= PNG_MAGIC.length
      && info.logoPng.subarray(0, 8).equals(PNG_MAGIC) ? info.logoPng : null;
    return { displayName: String(info.displayName || '').slice(0, 80), logoPng: png ? png.toString('base64') : null };
  }

  async function syncClub(token) {
    const body = clubBody();
    const hash = crypto.createHash('sha256').update(JSON.stringify(body)).digest('hex');
    if (setting('web_club_hash') === hash) return;
    const r = await send('/v1/web/club', body, token);
    if (r.status !== 200) throw refusal(r);
    putSetting('web_club_hash', hash);
  }

  // ---- 4. keys
  function decideKey(entry) {
    const row = one('SELECT * FROM web_users WHERE user_id = ?', entry.appUserId);
    // Already decided here (the reply to the server was lost): same key -> say yes again.
    if (row && row.state === 'active' && row.pub === entry.pub) return { ok: true, again: true };
    if (!row || row.state !== 'invited' || !row.invite_secret) return { ok: false };
    let secret = null;
    try { secret = crypt.decrypt(row.invite_secret); } catch { secret = null; } // restored backup: can't be read
    return { ok: secret != null && macOk(secret, entry.pub, entry.pubMac) };
  }

  function recordDecision(entry, ok) {
    const t = now();
    atomically(() => {
      const row = one('SELECT state FROM web_users WHERE user_id = ?', entry.appUserId);
      if (!row || row.state !== 'invited') return; // a newer invite or a removal came in meanwhile: leave it
      if (ok) {
        run(`UPDATE web_users SET state = 'active', pub = ?, pub_ok_at = ?, accepted_at = ?, invite_secret = NULL, updated_at = ? WHERE user_id = ?`, entry.pub, t, t, t, entry.appUserId);
      } else {
        run(`UPDATE web_users SET state = 'refused', invite_secret = NULL, updated_at = ? WHERE user_id = ?`, t, entry.appUserId);
      }
      const name = one('SELECT username FROM users WHERE id = ?', entry.appUserId)?.username || null;
      run('INSERT INTO activity_log (user, action, details) VALUES (?, ?, ?)', '—', ok ? 'web.key_ok' : 'web.key_refused', name);
    });
  }

  // The server moved on after we had said yes (key changed / no longer pending): the local "active" would be a
  // lie, so it becomes refused and the admin invites again. Never activates anything.
  function revertActivation(entry) {
    const t = now();
    atomically(() => {
      const row = one('SELECT state, pub FROM web_users WHERE user_id = ?', entry.appUserId);
      if (!row || row.state !== 'active' || row.pub !== entry.pub) return;
      run(`UPDATE web_users SET state = 'refused', pub = NULL, pub_ok_at = NULL, accepted_at = NULL, invite_secret = NULL, updated_at = ? WHERE user_id = ?`, t, entry.appUserId);
      const name = one('SELECT username FROM users WHERE id = ?', entry.appUserId)?.username || null;
      run('INSERT INTO activity_log (user, action, details) VALUES (?, ?, ?)', '—', 'web.key_refused', name);
    });
  }

  // snap: invite_id + reset_count of each web user as they were BEFORE the users request. A user re-invited while
  // that request was in flight has a new invite: the old key must not decide anything for it.
  async function answerKeys(keys, token, snap) {
    for (const entry of Array.isArray(keys) ? keys : []) {
      if (!Number.isInteger(entry?.appUserId) || typeof entry.pub !== 'string') continue;
      const now_ = one('SELECT invite_id, reset_count FROM web_users WHERE user_id = ?', entry.appUserId);
      const was = snap.get(entry.appUserId);
      if (!was || !now_ || was.invite_id !== now_.invite_id || was.reset_count !== now_.reset_count) {
        log('web', 'key answer skipped: invite changed');
        continue; // the next sync meets the new invite
      }
      const { ok, again } = decideKey(entry);
      if (!again) recordDecision(entry, ok); // local first: the server's retry path is idempotent, ours is too
      const r = await send(`/v1/web/users/${entry.appUserId}/key`, { pub: entry.pub, ok }, token);
      if (r.status === 409 || r.status === 404) {
        log('web', 'key answer already settled');
        if (ok) revertActivation(entry); // only a refusal may treat this as done
        continue;
      }
      if (r.status !== 200) throw refusal(r);
      if (ok) { try { onActivated(entry.appUserId); } catch {} }
    }
  }

  // ---- 5. audit: rows + cursor in ONE transaction, so a power cut never loses or doubles an event
  function importAudit(events) {
    const list = (Array.isArray(events) ? events : []).filter((e) => Number.isInteger(e?.id) && e.id > 0);
    const after = Number(setting('web_audit_after')) || 0;
    const fresh = list.filter((e) => e.id > after).sort((a, b) => a.id - b.id);
    if (!fresh.length) return 0;
    atomically(() => {
      const names = new Map(db.prepare('SELECT id, username FROM users').all().map((u) => [u.id, u.username]));
      const ins = db.prepare(
        `INSERT INTO activity_log (at, user, action, details, meta)
         VALUES (CASE WHEN ? IS NULL THEN datetime('now','localtime') ELSE datetime(? / 1000, 'unixepoch', 'localtime') END, ?, ?, ?, ?)`
      );
      for (const e of fresh) {
        if (!Number.isInteger(e.at) || e.at < MIN_AT || e.at > MAX_AT) continue; // a bad event is skipped, the cursor still moves past it
        const at = e.at;
        const kind = safeKind(e.kind);
        if (SKIP_KINDS.has(kind)) continue;
        ins.run(at, at, names.get(e.appUserId) || '—', `web.${kind}`, null, metaText(e.meta, safeText(e.ip, 64)));
      }
      putSetting('web_audit_after', fresh[fresh.length - 1].id);
    });
    return fresh.length;
  }

  // ---- 6. users sent as removed. Rows already 'removed' here (admin untick) are deleted now that the server has
  // dropped them. Rows sent as removed only because the user became inactive / lost the Reports right become
  // 'removed' (deleted at the next sync, as for an untick); regaining the right then needs a fresh invite.
  function dropRemoved(sent, snap) {
    const ids = sent.filter((u) => u.state === 'removed').map((u) => u.appUserId);
    if (!ids.length) return;
    const t = now();
    atomically(() => {
      const del = db.prepare(`DELETE FROM web_users WHERE user_id = ? AND state = 'removed'`);
      const forget = db.prepare('DELETE FROM settings WHERE key IN (?, ?)'); // the extract's change key and time of this user
      const mark = db.prepare(`UPDATE web_users SET state = 'removed', invite_secret = NULL, invite_expires_at = NULL, synced_at = NULL, updated_at = ? WHERE user_id = ? AND state <> 'removed' AND reset_count = ?`); // a re-invite during the request is left alone
      for (const id of ids) {
        if (del.run(id).changes) { forget.run(`web_extract_key_${id}`, `web_extract_at_${id}`); continue; }
        if (!snap.has(id) || !mark.run(t, id, snap.get(id).reset_count).changes) continue;
        const name = one('SELECT username FROM users WHERE id = ?', id)?.username || String(id);
        run('INSERT INTO activity_log (user, action, details) VALUES (?, ?, ?)', '—', 'web.remove', `${name} (no access)`);
      }
    });
  }

  // The server's own counter and state against ours (an older copy of the data was restored, or the server was reset).
  // - local 'invited' but the server did not take the invite (its counter is ahead, or equal with another invite):
  //   our counter jumps above the server's; the same invite (id, secret) is sent again, so no new link is needed.
  // - local 'active' but the server holds no key for the user: refused, so the UI offers Reset.
  // snap holds what each row was when the request went out; a row that changed meanwhile is left alone.
  function reconcile(sent, serverUsers, snap) {
    if (!Array.isArray(serverUsers)) return false;
    const sentBy = new Map(sent.map((u) => [u.appUserId, u]));
    const t = now();
    let bumped = false;
    atomically(() => {
      for (const s of serverUsers) {
        const was = snap.get(s?.appUserId);
        const out = sentBy.get(s?.appUserId);
        if (!was || !out || out.state === 'removed' || !Number.isInteger(s.resetCount)) continue;
        const row = one('SELECT state, invite_id, reset_count FROM web_users WHERE user_id = ?', s.appUserId);
        if (!row || row.invite_id !== was.invite_id || row.reset_count !== was.reset_count || row.state !== was.state) continue;
        const behind = s.resetCount > row.reset_count
          || (s.resetCount === row.reset_count && s.state === 'invited' && !!out.inviteHash && typeof s.inviteHash === 'string' && s.inviteHash !== out.inviteHash);
        if (row.state === 'invited' && out.state === 'invited' && behind) {
          run('UPDATE web_users SET reset_count = ?, synced_at = NULL, updated_at = ? WHERE user_id = ?', Math.max(s.resetCount, row.reset_count) + 1, t, s.appUserId);
          bumped = true;
        } else if (row.state === 'active' && s.state !== 'active' && s.state !== 'key_pending') {
          run(`UPDATE web_users SET state = 'refused', pub = NULL, pub_ok_at = NULL, accepted_at = NULL, invite_secret = NULL, updated_at = ? WHERE user_id = ?`, t, s.appUserId);
          const name = one('SELECT username FROM users WHERE id = ?', s.appUserId)?.username || String(s.appUserId);
          run('INSERT INTO activity_log (user, action, details) VALUES (?, ?, ?)', '—', 'web.key_refused', `${name} (server)`);
        }
      }
    });
    return bumped;
  }

  async function round(token) {
    const users = listUsers(); // service.webUsers.listForSync: the permission code decides who is eligible
    const snap = new Map(db.prepare('SELECT user_id, invite_id, reset_count, state FROM web_users').all().map((w) => [w.user_id, w]));
    const r = await send('/v1/web/users', { users, auditAfter: Number(setting('web_audit_after')) || 0 }, token);
    if (r.status !== 200 || !r.json) throw refusal(r);
    const reply = r.json;
    dropRemoved(users, snap);
    if (reply.webEnabled === false) throw new Stop('off');
    const bumped = reconcile(users, reply.users, snap);
    // Keys first: a key answer is time-critical for the user waiting in the browser, the audit import is not.
    await answerKeys(reply.pendingKeys, token, snap);
    try {
      importAudit(reply.audit);
    } catch (err) {
      log('web', 'audit import failed', err && err.message);
      throw new Stop('fail', 'AUDIT');
    }
    return bumped || (Array.isArray(reply.audit) && reply.audit.length >= 500); // another round: the bumped invite goes out now
  }

  async function work() {
    const token = getToken();
    if (!token) return { ok: false, reason: 'NO_TOKEN' };
    try {
      await syncClub(token);
    } catch (err) {
      if (err instanceof Stop && err.kind === 'off') throw err;
      log('web', 'club info failed', err instanceof Stop ? err.code : err && err.message); // never blocks the users round
    }
    for (let i = 0; i < MAX_ROUNDS; i++) {
      if (!(await round(token))) break;
    }
    return { ok: true };
  }

  const holdFor = (ms) => { holdFrom = now(); holdUntil = holdFrom + ms; };
  const held = () => { const t = now(); return t >= holdFrom && t < holdUntil; };

  async function syncOnce() {
    if (!policy.get().enabled) return { ok: false, reason: 'WEB_OFF' };
    if (running) return running;
    if (held()) return { ok: false, reason: 'BACKOFF' };
    running = (async () => {
      try {
        const out = await work();
        if (out.ok) {
          failures = 0;
          holdUntil = 0;
          st.lastSyncAt = now();
          st.lastError = null;
        }
        return out;
      } catch (err) {
        if (err instanceof Stop && err.kind === 'off') {
          policy.set({ enabled: false, address: null });
          st.lastError = null;
          return { ok: false, reason: 'WEB_OFF' };
        }
        if (err instanceof Stop && err.kind === 'quiet') {
          holdFor(Math.min(Math.max(err.waitMs, MIN_QUIET_MS), MAX_RETRY_AFTER_MS));
          return { ok: false, reason: err.code };
        }
        const code = err instanceof Stop ? err.code : 'INTERNAL';
        if (!(err instanceof Stop)) log('web', 'sync failed', err && err.message); // message only: no payloads
        holdFor(BACKOFF_MS[Math.min(failures, BACKOFF_MS.length - 1)]);
        failures++;
        st.lastError = code;
        return { ok: false, reason: code };
      } finally {
        running = null;
      }
    })();
    return running;
  }

  return {
    syncOnce,
    status: () => ({ ...st }),
  };
}

module.exports = { createWebSync, macOk };
