// Builds, locks and uploads the reports extract of every active web user (main computer only). This is the one place
// where club data leaves the PC, so:
//  - only the FINAL locked file (*.fcmrpt) is ever uploaded, never a *.tmp or a plain database;
//  - the plain snapshot and the plain extract are deleted as soon as they are used, every file again in `finally`, and
//    leftovers of a power cut are swept at the start of each run;
//  - one run at a time (a second call waits, and several waiting calls become ONE run), so a copy cycle and "user just
//    activated" never build the same extract twice in parallel;
//  - nothing secret is logged (token, keys, file bytes): fixed messages only.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const { buildExtract } = require('../webExtract');
const { REPORT_API } = require('../reportQueries.mjs');
const format = require('../copies/format');

const MAX_AGE_MS = 12 * 3600 * 1000; // uploaded again after this even if nothing changed (the server alerts at 24 h)
const BACKOFF_MS = [60, 300, 900, 3600].map((s) => s * 1000);
const MAX_RETRY_AFTER_MS = 3600 * 1000;
const MIN_QUIET_MS = 30 * 1000;
const SKIP_HOLD_MS = 15 * 60 * 1000; // NOT_ACTIVE / 404: the next sync fixes the state, don't ask again meanwhile
const UPLOAD_TIMEOUT_MS = 10 * 60 * 1000;
const MAX_REPLY_BYTES = 65536;
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // the server's limit (413 TOO_BIG): bigger is not even tried
const PROBE_TIMEOUT_MS = 15 * 1000;
const LEFTOVER_RE = /^web-.*\.(tmp|fcmrpt|db)$/;

// http only for this machine (tests / local server); everything else must be https
function safeBase(url) {
  try {
    const u = new URL(String(url));
    const ok = u.protocol === 'https:' || (u.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname));
    return ok ? String(url).replace(/\/+$/, '') : null;
  } catch {
    return null;
  }
}

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const rm = (f) => { try { fs.rmSync(f, { force: true }); } catch {} };

async function readCapped(res) {
  try {
    const t = await res.text();
    return t.length > MAX_REPLY_BYTES ? null : t;
  } catch {
    return null;
  }
}

// The outcome of one user's attempt that is not a success. kind: skip (hold, not an error) | quiet (wait) | fail (ladder)
class Stop extends Error {
  constructor(kind, code, waitMs = 0) {
    super(code || kind);
    this.kind = kind;
    this.code = code || null;
    this.waitMs = waitMs;
  }
}

function createWebExtracts({
  url, dir, db, getToken, snapshot, publicUserOf, clubName = () => '', clockNow = () => new Date(),
  dataStamp = null, fetchImpl = (typeof fetch === 'function' ? fetch : null), log = () => {}, uploadTimeoutMs = UPLOAD_TIMEOUT_MS,
}) {
  const base = safeBase(url);
  const st = { lastRunAt: null, lastError: null };
  const holds = new Map(); // userId -> { from, until }: no attempt before `until`; `from` spots a clock that went back
  const fails = new Map(); // userId -> consecutive failures (backoff ladder)
  let running = null;
  let queued = null; // { all, ids:Set, promise } — what waits for the current run

  const one = (sql, ...a) => db.prepare(sql).get(...a);
  const setting = (k) => one('SELECT value FROM settings WHERE key = ?', k)?.value;
  const put = (k, v) => db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, String(v));

  // The key and its time belong together: one transaction.
  function remember(userId, key, at) {
    const own = !db.isTransaction;
    if (own) db.exec('BEGIN IMMEDIATE');
    try {
      put(`web_extract_key_${userId}`, key);
      put(`web_extract_at_${userId}`, at);
      if (own) db.exec('COMMIT');
    } catch (err) {
      if (own) { try { db.exec('ROLLBACK'); } catch {} }
      throw err;
    }
  }

  const held = (id, t) => {
    const h = holds.get(id);
    if (!h) return false;
    if (t < h.from) { holds.set(id, { from: t, until: t + (h.until - h.from) }); return true; } // clock went back: keep the length
    return t < h.until;
  };
  const hold = (id, t, ms) => holds.set(id, { from: t, until: t + ms });

  // Leftovers of a power cut (plain snapshot / extract, half-written locked file). Safe: one run at a time and the
  // app runs once per PC.
  function sweep() {
    try {
      for (const name of fs.readdirSync(dir)) if (LEFTOVER_RE.test(name)) rm(path.join(dir, name));
    } catch {}
  }

  const defaultStamp = () => {
    const r = one('SELECT COALESCE(MAX(id), 0) AS m, COUNT(*) AS n FROM activity_log');
    return `${r.m}/${r.n}`;
  };

  function eligible(a) {
    if (!a || a.active === false) return false;
    return !!a.is_admin || (a.perms || []).includes('reports.view') || (a.perms || []).includes('reports.dashboard');
  }

  // What the extract depends on besides the data: the user's rights, role permissions, groups, admin flag, key, club name.
  function changeKey(stamp, a, pub, club) {
    return sha(JSON.stringify([stamp, a.id, a.username, a.full_name ?? null, !!a.is_admin, a.rights ?? null,
      [...(a.perms || [])].sort(), a.groups ?? null, pub, club]));
  }

  function pubRaw(pub) {
    if (typeof pub !== 'string' || !/^[A-Za-z0-9_-]+$/.test(pub)) return null;
    const b = Buffer.from(pub, 'base64url');
    return b.length === 32 && b.toString('base64url') === pub ? b : null;
  }

  // When the server answers early (409 / 429 / 503 before it reads the body) and closes the connection, fetch only
  // reports a network error and the status is lost. After such a failure ONE tiny request with the same headers and a
  // 1-byte body asks the same questions the server checks before reading the body; it never stores anything (a
  // 1-byte body is no extract: 400). Returns the status answer, or null when the server is really unreachable.
  async function probe(userId, madeAt, wrappedDk, token, signal) {
    const body = Buffer.from('x');
    try {
      const res = await fetchImpl(`${base}/v1/web/extract/${userId}`, {
        method: 'PUT',
        headers: {
          authorization: `Bearer ${token}`, 'content-type': 'application/octet-stream', 'content-length': '1',
          'x-sha256': sha(body), 'x-made-at': madeAt, 'x-report-api': String(REPORT_API), 'x-wrapped-dk': wrappedDk.toString('base64url'),
        },
        body,
        signal: AbortSignal.any([AbortSignal.timeout(PROBE_TIMEOUT_MS), ...(signal ? [signal] : [])]),
        redirect: 'error',
      });
      const text = await readCapped(res);
      let json = null;
      try { json = text ? JSON.parse(text) : null; } catch {}
      let retryAfterMs = 0;
      const ra = res.headers && res.headers.get && res.headers.get('retry-after');
      if (ra && /^\d{1,6}$/.test(ra.trim())) retryAfterMs = Math.min(Number(ra) * 1000, MAX_RETRY_AFTER_MS);
      return { status: res.status, json, retryAfterMs };
    } catch {
      return null;
    }
  }

  async function put_(userId, file, size, sha256, madeAt, wrappedDk, token, signal) {
    const ctrl = new AbortController();
    try {
      const res = await fetchImpl(`${base}/v1/web/extract/${userId}`, {
        method: 'PUT',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/octet-stream',
          'content-length': String(size),
          'x-sha256': sha256,
          'x-made-at': madeAt,
          'x-report-api': String(REPORT_API),
          'x-wrapped-dk': wrappedDk.toString('base64url'), // the browser unwraps the data key with its private key
        },
        body: Readable.toWeb(fs.createReadStream(file)),
        duplex: 'half',
        signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(uploadTimeoutMs), ...(signal ? [signal] : [])]),
        redirect: 'error',
      });
      const text = await readCapped(res);
      let json = null;
      try { json = text ? JSON.parse(text) : null; } catch {}
      let retryAfterMs = 0;
      const ra = res.headers && res.headers.get && res.headers.get('retry-after');
      if (ra && /^\d{1,6}$/.test(ra.trim())) retryAfterMs = Math.min(Number(ra) * 1000, MAX_RETRY_AFTER_MS);
      return { status: res.status, json, retryAfterMs };
    } catch {
      // includes an early answer that closed the connection: ask what the server said (409 / 429 / 503 are then handled properly)
      if (signal && signal.aborted) throw new Stop('abort');
      const p = await probe(userId, madeAt, wrappedDk, token, signal);
      if (p && [403, 404, 409, 429, 503].includes(p.status)) throw refusal(p);
      throw new Stop('fail', 'NETWORK');
    }
  }

  function refusal(r) {
    const code = r.json && typeof r.json.error === 'string' ? r.json.error.slice(0, 40) : '';
    if (r.status === 429) return new Stop('quiet', 'RATE', Math.min(Math.max(r.retryAfterMs || 5 * 60 * 1000, MIN_QUIET_MS), MAX_RETRY_AFTER_MS));
    if (r.status === 503 && r.retryAfterMs) return new Stop('quiet', 'BUSY', Math.min(Math.max(r.retryAfterMs, MIN_QUIET_MS), MAX_RETRY_AFTER_MS));
    // 403 / 404 / 409: not (or no longer) active, or the server has no web: the next sync fixes the state
    if (r.status === 403 || r.status === 404 || (r.status === 409 && code === 'NOT_ACTIVE')) return new Stop('skip', code || `HTTP ${r.status}`);
    return new Stop('fail', code || `HTTP ${r.status}`);
  }

  // One user: build -> lock -> upload. Returns nothing; throws Stop.
  async function uploadFor(userId, account, pubBytes, snapFile, now, token, key, signal) {
    const id = `${userId}-${crypto.randomBytes(6).toString('hex')}`;
    const plain = path.join(dir, `web-${id}.sqlite.tmp`);
    const locked = path.join(dir, `web-${id}.fcmrpt`);
    try {
      if (signal && signal.aborted) throw new Stop('abort');
      let built;
      try {
        built = await buildExtract({ snapshotPath: snapFile, user: account, clubName: clubName(), now, outPath: plain });
      } catch {
        throw new Stop('fail', 'BUILD');
      }
      let enc;
      let wrapped;
      try {
        const dataKey = format.makeDataKey();
        wrapped = format.wrapDataKey(dataKey, pubBytes); // refuses only the published TEST key
        enc = await format.encryptDatabaseFile({
          srcFile: plain, dstFile: locked, dataKey, kid: format.kidOf(pubBytes), dkId: format.dkIdOf(wrapped),
        });
      } catch {
        throw new Stop('fail', 'ENCRYPT');
      } finally {
        rm(plain); // the plain extract never stays on disk
      }
      if (signal && signal.aborted) throw new Stop('abort');
      if (enc.size > MAX_UPLOAD_BYTES) throw new Stop('fail', 'TOO_BIG');
      const r = await put_(userId, locked, enc.size, enc.sha256, built.madeAt, wrapped, token, signal);
      if (r.status < 200 || r.status > 299) throw refusal(r);
      remember(userId, key, now.getTime());
    } finally {
      rm(plain);
      rm(locked);
      rm(`${plain}.tmp`);
    }
  }

  function candidates(ids) {
    const rows = db.prepare(`SELECT user_id, pub FROM web_users WHERE state = 'active' AND pub IS NOT NULL ORDER BY user_id`).all();
    return rows.filter((r) => !ids || ids.includes(r.user_id));
  }

  async function doRun(ids, signal) {
    const out = { uploaded: [], skipped: [], failed: [] };
    st.lastRunAt = clockNow().getTime();
    const token = getToken();
    if (!base || !fetchImpl || !token || typeof token !== 'string') { st.lastError = token ? 'URL' : 'NO_TOKEN'; return out; }
    fs.mkdirSync(dir, { recursive: true });
    sweep();

    const now = clockNow();
    const t = now.getTime();
    const stamp = String((dataStamp || defaultStamp)()); // read BEFORE the snapshot: a later change makes another run
    const club = String(clubName() || '');
    const todo = [];
    for (const r of candidates(ids)) {
      const account = publicUserOf(r.user_id);
      const raw = pubRaw(r.pub);
      if (!eligible(account) || !raw || held(r.user_id, t)) { out.skipped.push(r.user_id); continue; }
      const key = changeKey(stamp, account, r.pub, club);
      const age = t - (Number(setting(`web_extract_at_${r.user_id}`)) || 0);
      if (setting(`web_extract_key_${r.user_id}`) === key && age >= 0 && age < MAX_AGE_MS) { out.skipped.push(r.user_id); continue; }
      todo.push({ userId: r.user_id, account, raw, key });
    }
    if (!todo.length) return out;

    const snapFile = path.join(dir, `web-snap-${crypto.randomBytes(6).toString('hex')}.db`);
    try {
      try {
        snapshot(snapFile);
      } catch {
        st.lastError = 'SNAPSHOT';
        out.failed.push(...todo.map((u) => u.userId));
        return out;
      }
      for (const u of todo) {
        if (signal && signal.aborted) { out.skipped.push(u.userId); continue; } // stopped: nothing more is built or sent
        try {
          await uploadFor(u.userId, u.account, u.raw, snapFile, now, token, u.key, signal);
          fails.delete(u.userId);
          holds.delete(u.userId);
          out.uploaded.push(u.userId);
        } catch (err) {
          const tt = clockNow().getTime();
          if (signal && signal.aborted) { out.skipped.push(u.userId); continue; } // our own stop is no failure: no backoff
          if (err instanceof Stop && err.kind === 'skip') { hold(u.userId, tt, SKIP_HOLD_MS); out.skipped.push(u.userId); continue; }
          if (err instanceof Stop && err.kind === 'quiet') { hold(u.userId, tt, err.waitMs); out.skipped.push(u.userId); continue; }
          const code = err instanceof Stop ? err.code : 'INTERNAL';
          const n = fails.get(u.userId) || 0;
          fails.set(u.userId, n + 1);
          hold(u.userId, tt, BACKOFF_MS[Math.min(n, BACKOFF_MS.length - 1)]);
          st.lastError = code;
          if (!(err instanceof Stop)) log('web', 'extract failed', err && err.message); // message only
          out.failed.push(u.userId);
        }
      }
      if (!out.failed.length) st.lastError = null;
    } finally {
      rm(snapFile);
      sweep();
    }
    return out;
  }

  // Waiting callers share ONE next run (ids merged; "all" wins).
  function runOnce({ userIds } = {}, signal = null) {
    const ids = Array.isArray(userIds) ? userIds.map(Number) : null;
    if (!running) {
      running = doRun(ids, signal).catch((err) => { log('web', 'extract run crashed', err && err.message); return { uploaded: [], skipped: [], failed: [] }; })
        .finally(() => { running = null; });
      return running;
    }
    if (!queued) {
      queued = { all: false, ids: new Set(), promise: null };
      queued.promise = running.then(() => {
        const q = queued;
        queued = null;
        return runOnce(q.all ? {} : { userIds: [...q.ids] }, q.signal);
      });
    }
    queued.signal = signal; // the latest caller's stop covers the waiting run
    if (ids) ids.forEach((i) => queued.ids.add(i)); else queued.all = true;
    return queued.promise;
  }

  return { runOnce, sweep, status: () => ({ ...st }) };
}

module.exports = { createWebExtracts, MAX_AGE_MS };
