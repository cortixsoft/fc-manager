// Persisted note «cancel these due price changes»: a restored "before-price-change" file still has them scheduled and
// due, and applying them again would undo the restore. Written (atomically) BEFORE the file swap, removed only after
// the cancel committed. It carries the ids found in the restored file, so a power cut before the swap (old database,
// whose rows are already applied) cancels nothing.
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');
const { readJsonSafe, writeJsonSafe } = require('./safeFile');

const drop = (file) => ['', '.tmp', '.bak'].forEach((x) => fs.rmSync(file + x, { force: true }));

// Ids of the rows the restore file still has as scheduled; [] when it has none or no such table.
function scheduledIds(source) {
  const db = new DatabaseSync(source, { readOnly: true });
  try {
    return db.prepare(`SELECT id FROM price_changes WHERE status = 'scheduled'`).all().map((r) => r.id);
  } catch {
    return [];
  } finally {
    db.close();
  }
}

// Writes the marker for `source`; returns false (and writes nothing) when there is nothing to cancel.
function write(file, source) {
  const ids = scheduledIds(source);
  if (!ids.length) return false;
  writeJsonSafe(file, { ids }, 2, { backup: false });
  return true;
}

// true: nothing pending or the cancel just committed; false: it failed, the marker stays and applying must wait.
function settle({ file, cancelDue, logger }) {
  const m = readJsonSafe(file).data;
  if (!m) return true;
  try {
    cancelDue(Array.isArray(m.ids) ? m.ids : []);
    drop(file);
    return true;
  } catch (err) {
    logger?.error('price-change', 'cancelling the due change after a restore failed; will retry', err);
    return false;
  }
}

module.exports = { write, drop, settle, scheduledIds };
