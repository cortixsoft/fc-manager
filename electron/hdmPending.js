// Payments whose ՀԴՄ receipt is printed (or may be) but which are not saved yet. The real ՀԴՄ prints first and the
// payment is saved after it: a power cut in between would leave a fiscal receipt with no payment. So the job is written
// to disk before the receipt is sent, its receipt number is added when the ՀԴՄ answers, and it is removed once the
// payment is saved. What is left after a restart is shown to the cashier (src/components/Hdm.jsx).
const { randomUUID } = require('crypto');
const { readJsonSafe, writeJsonSafe } = require('./safeFile');

function createHdmPending(file, { warn = () => {} } = {}) {
  const printing = new Set(); // on their way to the ՀԴՄ right now: not left over
  const read = () => {
    const list = readJsonSafe(file).data?.list;
    return Array.isArray(list) ? list.filter((e) => e && e.id && e.job) : [];
  };
  const write = (list) => writeJsonSafe(file, { list }, 0, { backup: false });

  // [{ id, at, job, result }]; result null: it is not known whether the receipt was printed.
  const list = () => read().filter((e) => !printing.has(e.id));
  const done = (id) => {
    const all = read();
    if (all.some((e) => e.id === id)) write(all.filter((e) => e.id !== id));
  };

  // The receipt is printed: its result (also the number the cashier typed from the paper, before the payment is saved).
  const printed = (id, result) => write(read().map((e) => (e.id === id ? { ...e, result } : e)));

  // send(): hdm.printReceipt's answer. The answer gets pendingId while the job is remembered: call done(pendingId) after saving.
  async function print(job, send) {
    const id = randomUUID();
    try {
      write([...read(), { id, at: new Date().toISOString(), job, result: null }]);
    } catch (err) {
      return { ok: false, error: 'HDM_NOTE_FAILED', detail: err.message, uncertain: false };
    }
    printing.add(id);
    try {
      const r = await send();
      try {
        if (r.ok) printed(id, r.result);
        else if (!r.uncertain) done(id);
      } catch (err) {
        warn(`could not update the note of receipt ${r.result?.receiptNo || '?'}: ${err.message}`);
      }
      return r.ok || r.uncertain ? { ...r, pendingId: id } : r;
    } finally {
      printing.delete(id);
    }
  }

  return { list, done, printed, print };
}

module.exports = { createHdmPending };
