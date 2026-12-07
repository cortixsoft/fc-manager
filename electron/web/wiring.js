// Starts the web sync on the main computer only: every 5 minutes, soon after start, when the policy turns on, and
// on demand (kick) after an invite / removal / users or roles save. One sync at a time; a kick during a run
// schedules one more afterwards. Timers are unref'd so they never keep the app alive; stop() clears everything.
const { createWebSync } = require('./sync');

const EVERY_MS = 5 * 60 * 1000;
const FIRST_MS = 20 * 1000;
const KICK_DELAY_MS = 1000; // lets a burst of saves collapse into one sync

function createWebWiring({ role, setTimer = setTimeout, clearTimer = clearTimeout, policy, log = () => {}, ...deps }) {
  const sync = createWebSync({ policy, log, ...deps });
  let started = false;
  let firstTimer = null;
  let everyTimer = null;
  let kickTimer = null;
  let off = null;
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
    if (again) { again = false; return runNow(); }
    return undefined;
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
      off = policy.onChange((p) => { if (p.enabled) kick(); });
      return true;
    },
    stop() {
      started = false;
      for (const h of [firstTimer, everyTimer, kickTimer]) if (h) { try { clearTimer(h); } catch {} }
      firstTimer = everyTimer = kickTimer = null;
      if (off) { off(); off = null; }
    },
    kick,
    runNow,
    status: () => sync.status(),
  };
}

module.exports = { createWebWiring, EVERY_MS };
