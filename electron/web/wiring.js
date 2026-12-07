// Starts the web sync on the main computer only: every 5 minutes, soon after start, when the policy turns on, and
// on demand (kick) after an invite / removal / users or roles save. One sync at a time; a kick during a run
// schedules one more afterwards. Timers are unref'd so they never keep the app alive; stop() clears everything.
const { createWebSync } = require('./sync');

const EVERY_MS = 5 * 60 * 1000;
const FIRST_MS = 20 * 1000;
const KICK_DELAY_MS = 1000; // lets a burst of saves collapse into one sync
const EXTRACT_EVERY_MS = 12 * 3600 * 1000;
const EXTRACT_POLL_MS = 5 * 60 * 1000;
const EXTRACT_RETRY_MS = 5 * 60 * 1000;

function createWebWiring({ role, setTimer = setTimeout, clearTimer = clearTimeout, policy, log = () => {}, extracts = null, onActivated = () => {}, ...deps }) {
  const sync = createWebSync({ policy, log, ...deps, onActivated: (id) => { try { onActivated(id); } catch {} extractsSoon([id]); } });
  let started = false;
  let firstTimer = null;
  let everyTimer = null;
  let kickTimer = null;
  let off = null;
  let extractEvery = null;
  let extractPoll = null;
  let busy = null;
  let again = false;

  const unref = (h) => { try { h && h.unref && h.unref(); } catch {} return h; };

  async function runNow() {
    if (busy) { again = true; return busy; }
    busy = (async () => {
      try { await sync.syncOnce(); } catch (err) { log('web', 'sync crashed', err && err.message); }
    })();
    await busy;
    busy = null;
    if (again && started) { again = false; return runNow(); } // never after stop()
    again = false;
    return undefined;
  }

  // ---- extracts: soon after a trigger (debounced, ids merged), and every 12 h. Host only, only while web is on.
  let extractTimer = null;
  let extractRetry = null;
  let extractAll = false;
  let extractAbort = null; // aborts the upload in flight when the wiring stops
  const extractIds = new Set();

  async function runExtracts() {
    extractTimer = null;
    const ids = extractAll ? null : [...extractIds];
    extractAll = false;
    extractIds.clear();
    if (!extracts || !started || !policy.get().enabled) return;
    const ctrl = new AbortController();
    extractAbort = ctrl;
    try {
      const r = await extracts.runOnce(ids ? { userIds: ids } : {}, ctrl.signal);
      if (r.failed.length && started && !extractRetry) { // try again later; the extracts' own backoff decides who is due
        extractRetry = unref(setTimer(() => { extractRetry = null; extractsSoon(); }, EXTRACT_RETRY_MS));
      }
    } catch (err) {
      log('web', 'extract run crashed', err && err.message);
    } finally {
      if (extractAbort === ctrl) extractAbort = null;
    }
  }

  // userIds omitted = everyone.
  function extractsSoon(userIds) {
    if (!extracts || !started) return;
    if (Array.isArray(userIds)) userIds.forEach((i) => extractIds.add(i)); else extractAll = true;
    if (!extractTimer) extractTimer = unref(setTimer(runExtracts, KICK_DELAY_MS));
  }

  // Copies may be off: this 5 min check keeps the web data fresh (unchanged users are skipped by their change key).
  function armPoll() {
    extractPoll = unref(setTimer(() => { armPoll(); extractsSoon(); }, EXTRACT_POLL_MS));
  }

  function armExtracts() {
    extractEvery = unref(setTimer(() => { armExtracts(); extractsSoon(); }, EXTRACT_EVERY_MS));
  }

  function arm() {
    everyTimer = unref(setTimer(() => { arm(); runNow(); }, EVERY_MS));
  }

  // Soon, but debounced.
  function kick() {
    if (!started) return Promise.resolve();
    if (kickTimer) return Promise.resolve();
    kickTimer = unref(setTimer(() => { kickTimer = null; runNow(); }, KICK_DELAY_MS));
    return Promise.resolve();
  }

  return {
    // Only the host talks to /v1/web/*; any other role gets false and nothing is armed.
    start() {
      if (role !== 'host' || started) return false;
      started = true;
      firstTimer = unref(setTimer(() => { firstTimer = null; runNow(); }, FIRST_MS));
      arm();
      if (extracts) {
        try { extracts.sweep(); } catch {} // a power cut may have left a plain extract behind
        armExtracts();
        armPoll();
        extractsSoon(); // the 12 h rule and anything missed while the app was off
      }
      off = policy.onChange((p) => { if (p.enabled) kick(); });
      return true;
    },
    stop() {
      started = false;
      again = false;
      if (extractAbort) { try { extractAbort.abort(); } catch {} extractAbort = null; }
      for (const h of [firstTimer, everyTimer, kickTimer, extractTimer, extractRetry, extractEvery, extractPoll]) if (h) { try { clearTimer(h); } catch {} }
      firstTimer = everyTimer = kickTimer = extractTimer = extractRetry = extractEvery = extractPoll = null;
      extractAll = false;
      extractIds.clear();
      if (off) { off(); off = null; }
    },
    kick,
    extractsSoon,
    runNow,
    status: () => sync.status(),
  };
}

module.exports = { createWebWiring, EVERY_MS };
