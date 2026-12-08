// Test adapter over node:sqlite for the shared extract code (the browser gets a WebAssembly one later).
const { DatabaseSync } = require('node:sqlite');

async function openAdapter(file, { readOnly = false } = {}) {
  const { bindParams } = await import('../../electron/extractRpc.mjs');
  const db = new DatabaseSync(file, readOnly ? { readOnly: true } : {});
  return {
    db,
    all: (sql, p) => db.prepare(sql).all(bindParams(sql, p)),
    one: (sql, p) => db.prepare(sql).get(bindParams(sql, p)),
    run: (sql, p) => db.prepare(sql).run(bindParams(sql, p)),
    fn: (name, f) => db.function(name, f),
  };
}

module.exports = { openAdapter };
