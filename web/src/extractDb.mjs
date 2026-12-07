// The per-user extract in the browser: SQLite WebAssembly, in memory, no worker, no OPFS (the page's CSP forbids
// workers). Same adapter shape as the node:sqlite test adapter, so results deep-equal the app's.
import { createExtractRpc, bindParams } from '../../electron/extractRpc.mjs';

// loadSqlite({ locateFile }): the browser build passes Vite's URL of sqlite3.wasm (e.g.
// `(name) => name.endsWith('.wasm') ? wasmUrl : name`); in Node the package finds its own .wasm.
let loading = null;
export function loadSqlite(options = {}) {
  if (!loading) {
    loading = import('@sqlite.org/sqlite-wasm')
      .then((m) => m.default(options.locateFile ? { locateFile: options.locateFile } : {}))
      .catch((err) => { loading = null; throw err; });
  }
  return loading;
}

// oo1 named binds need the prefix the SQL used; bindParams returns bare names.
function withPrefixes(sql, params) {
  const bind = {};
  for (const [name, v] of Object.entries(bindParams(sql, params))) {
    const prefix = new RegExp(`([:$@])${name}(?![A-Za-z0-9_])`).exec(sql)[1];
    bind[prefix + name] = v;
  }
  return bind;
}

// node:sqlite rows have a null prototype; match it so deep-equal holds.
const plain = (row) => Object.assign(Object.create(null), row);

export function openExtractDb(sqlite3, bytes) {
  const { capi, wasm, oo1 } = sqlite3;
  const db = new oo1.DB(':memory:', 'c');
  const p = wasm.allocFromTypedArray(bytes); // sqlite takes over this memory (FREEONCLOSE)
  const rc = capi.sqlite3_deserialize(
    db.pointer, 'main', p, bytes.length, bytes.length,
    capi.SQLITE_DESERIALIZE_FREEONCLOSE | capi.SQLITE_DESERIALIZE_RESIZEABLE,
  );
  if (rc) { db.close(); throw new Error(`EXTRACT_BAD_DB ${rc}`); }
  const rows = (sql, params) => db.exec({ sql, bind: withPrefixes(sql, params), rowMode: 'object', returnValue: 'resultRows' });
  return {
    all: (sql, params) => rows(sql, params).map(plain),
    one: (sql, params) => { const r = rows(sql, params)[0]; return r ? plain(r) : undefined; },
    fn: (name, f) => db.createFunction(name, (_ctx, ...args) => f(...args), { arity: -1, deterministic: true }),
    close: () => db.close(),
  };
}

export const createWebRpc = (adapter) => createExtractRpc(adapter);
