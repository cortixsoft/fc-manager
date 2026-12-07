// The per-user extract in the browser: SQLite WebAssembly, in memory, no worker, no OPFS (the page's CSP forbids
// workers). Same adapter shape as the node:sqlite test adapter, so results deep-equal the app's.
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { createExtractRpc, bindParams } from '../../electron/extractRpc.mjs';

// loadSqlite({ locateFile, wasmBinary }): the browser build passes Vite's URL of sqlite3.wasm (e.g.
// `(name) => name.endsWith('.wasm') ? wasmUrl : name`); in Node the package finds its own .wasm.
// Loaded once: a later call with a different locateFile throws instead of silently ignoring it.
// OPFS: the package has no switch to turn its OPFS VFS off. It needs a worker plus SharedArrayBuffer
// (COOP/COEP), neither of which this page has, so it does not install; we never use it.
let loading = null;
let loadedWith = null;
export function loadSqlite(options = {}) {
  const locate = options.locateFile || null;
  if (loading) {
    if (locate !== loadedWith) throw new Error('SQLITE_ALREADY_LOADED_WITH_OTHER_OPTIONS');
    return loading;
  }
  loadedWith = locate;
  // Static import (not import()): the page has one script file and so one SRI hash. wasmBinary() is the browser's
  // integrity-checked fetch of the .wasm; Node omits it and the package finds its own file.
  loading = Promise.resolve(options.wasmBinary ? options.wasmBinary() : null)
    .then((bytes) => sqlite3InitModule({ ...(locate ? { locateFile: locate } : {}), ...(bytes ? { wasmBinary: bytes } : {}) }))
    .catch((err) => { loading = null; loadedWith = null; throw err; });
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
  let p = 0;
  try {
    p = wasm.allocFromTypedArray(bytes);
    const rc = capi.sqlite3_deserialize(
      db.pointer, 'main', p, bytes.length, bytes.length,
      capi.SQLITE_DESERIALIZE_FREEONCLOSE | capi.SQLITE_DESERIALIZE_READONLY, // read-only: nothing can write
    );
    p = 0; // sqlite owns the buffer now, also when it fails (FREEONCLOSE)
    if (rc) throw new Error(`deserialize ${rc}`);
    // Not a database -> throws; zero bytes make a valid but empty one, which is no extract either.
    if (!db.selectValue('SELECT count(*) FROM sqlite_master')) throw new Error('empty');
  } catch (err) {
    if (p) wasm.dealloc(p);
    db.close();
    throw new Error('EXTRACT_BAD_DB', { cause: err });
  }
  const rows = (sql, params) => db.exec({ sql, bind: withPrefixes(sql, params), rowMode: 'object', returnValue: 'resultRows' });
  return {
    all: (sql, params) => rows(sql, params).map(plain),
    one: (sql, params) => { const r = rows(sql, params)[0]; return r ? plain(r) : undefined; },
    fn: (name, f) => db.createFunction(name, (_ctx, ...args) => f(...args), { arity: -1, deterministic: true }),
    close: () => db.close(),
  };
}

export const createWebRpc = (adapter) => createExtractRpc(adapter);
