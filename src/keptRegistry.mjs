// Pages register getters for state worth keeping across Back (search text, tab...).

export function createKeptRegistry() {
  const getters = new Map();
  let restoring = null;
  return {
    register(name, getValue) {
      getters.set(name, getValue);
      // Only remove our own getter, in case the name was re-registered meanwhile.
      return () => { if (getters.get(name) === getValue) getters.delete(name); };
    },
    collect() {
      const out = {};
      // One broken getter must not break navigation: its key is just skipped.
      for (const [name, get] of getters) {
        try {
          out[name] = get();
        } catch {}
      }
      return out;
    },
    setRestoring(kept) { restoring = kept || null; },
    initial(name, fallback) {
      return restoring && name in restoring ? restoring[name] : fallback;
    },
  };
}
