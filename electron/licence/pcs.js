// Which client PCs the Main PC has admitted, for the licence's PC limit. maxPcs counts the Main PC itself, so a licence
// for 3 PCs admits 2 client PCs. A PC is remembered across restarts (a power cut must not let a 3rd one take a place
// before the others reconnect) and forgotten after 30 days unseen (a replaced PC frees its place on its own).
// A saved file that cannot be read or written never stops a call: counting just starts again from what it can see.
const DAY = 86400000;
const FORGET_AFTER_DAYS = 30;

function createPcRegistry({ load, save, now = Date.now }) {
  let pcs = null; // pcId → 'YYYY-MM-DD' last seen
  const map = () => {
    if (!pcs) {
      try {
        const d = load();
        pcs = d && d.pcs && typeof d.pcs === 'object' ? { ...d.pcs } : {};
      } catch {
        pcs = {};
      }
    }
    return pcs;
  };
  const persist = () => {
    try {
      save({ pcs: map() });
    } catch {}
  };

  function admit(pcId, { maxPcs = null } = {}) {
    // No limit applies (release A, or an unlimited licence): remember nothing, so the list is not filled with every PC
    // ever seen before the limit exists; the first PCs to connect once a limit applies take the places.
    if (maxPcs == null) return { ok: true };
    // A call that names no PC cannot be counted, so it cannot take a place: refused while a limit applies.
    if (!pcId) return { ok: false, error: 'LICENCE_LIMIT_PCS' };
    const t = now();
    const today = new Date(t).toISOString().slice(0, 10);
    const known = map();
    let changed = false;
    for (const [id, seen] of Object.entries(known)) {
      if (t - Date.parse(seen) > FORGET_AFTER_DAYS * DAY) {
        delete known[id];
        changed = true;
      }
    }
    let result = { ok: true };
    if (known[pcId]) {
      if (known[pcId] !== today) {
        known[pcId] = today;
        changed = true;
      }
    } else if (maxPcs != null && Object.keys(known).length >= Math.max(0, maxPcs - 1)) {
      result = { ok: false, error: 'LICENCE_LIMIT_PCS' };
    } else {
      known[pcId] = today;
      changed = true;
    }
    if (changed) persist();
    return result;
  }

  return { admit };
}

module.exports = { createPcRegistry };
