// The server's say on the web reports ({ enabled, address }), kept across restarts. Only a well-formed https
// address counts; anything else means "off", so a bad reply can never point the extract at a strange host.
const ADDRESS_RE = /^https:\/\/[a-z0-9-]+\.[a-z0-9.-]+$/;

const clean = (v) => {
  if (!v || typeof v !== 'object' || typeof v.enabled !== 'boolean') return null;
  const ok = v.enabled && typeof v.address === 'string' && ADDRESS_RE.test(v.address);
  return { enabled: ok, address: ok ? v.address : null };
};

function createWebPolicy({ load, save }) {
  const listeners = new Set();
  let state = { enabled: false, address: null, at: null };
  try {
    const raw = load();
    const saved = clean(raw);
    if (saved) state = { ...saved, at: Number.isFinite(raw.at) ? raw.at : null };
  } catch {}

  function set(input) {
    const next = clean(input);
    if (!next) return; // malformed: leave as is
    if (next.enabled === state.enabled && next.address === state.address) return;
    state = { ...next, at: Date.now() };
    try { save({ ...state }); } catch {} // a failed save must not stop the policy from applying
    for (const fn of [...listeners]) { try { fn({ ...state }); } catch {} }
  }

  return {
    set,
    get: () => ({ ...state }),
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}

module.exports = { createWebPolicy, ADDRESS_RE };
