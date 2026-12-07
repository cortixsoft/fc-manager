import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { REPORT_API } from '../electron/reportQueries.mjs';

// The browser page for the club's web reports (BL-29). Built into dist-web/<REPORT_API>/, the folder the server
// serves (src/web/bundle.js). Absolute base: the server serves /assets/* and /invite/<id> from the same root.
const here = path.dirname(fileURLToPath(import.meta.url));

// sha384 of the sqlite wasm, put into the page's code so the fetch of the .wasm is integrity-checked.
const wasmFile = createRequire(import.meta.url).resolve('@sqlite.org/sqlite-wasm/sqlite3.wasm');
const wasmSha384 = 'sha384-' + crypto.createHash('sha384').update(fs.readFileSync(wasmFile)).digest('base64');

// The sqlite package starts Workers (its OPFS storage and the worker API) that we never use: the CSP has no
// worker-src, so they could not run anyway. Cut them so no worker file ships and the bundle holds no Worker.
// Throws when the package changes shape, so an upgrade cannot silently bring the workers back.
const NO_WORKER = '(() => { throw new Error("NO_WORKER"); })()';
const WORKER_SITES = [
  /new Worker\(new URL\("sqlite3-worker1\.mjs", import\.meta\.url\), \{ type: "module" \}\)/,
  /\(\(\) => \{\s*const url = new URL\("sqlite3-opfs-async-proxy\.js", import\.meta\.url\);[\s\S]*?return new Worker\(url\.toString\(\)\);\s*\}\)\(\)/,
];

function noSqliteWorkers() {
  return {
    name: 'fcm-no-sqlite-workers',
    enforce: 'pre',
    transform(code, id) {
      if (!/sqlite-wasm[\\/]dist[\\/]index\.mjs$/.test(id)) return null;
      let out = code;
      for (const re of WORKER_SITES) {
        if (!re.test(out)) throw new Error('fcm-no-sqlite-workers: sqlite-wasm changed, update WORKER_SITES');
        out = out.replace(re, NO_WORKER);
      }
      return { code: out, map: null };
    },
  };
}

export default defineConfig({
  root: here,
  base: '/',
  plugins: [noSqliteWorkers(), react()],
  publicDir: false,
  define: { __SQLITE_WASM_SHA384__: JSON.stringify(wasmSha384) },
  build: {
    outDir: path.resolve(here, '..', 'dist-web', String(REPORT_API)),
    emptyOutDir: true,
    assetsInlineLimit: 0, // keep every asset a real file: the CSP allows data: for images only
    sourcemap: false,
    modulePreload: { polyfill: false }, // the polyfill is extra script that current browsers do not need
    chunkSizeWarningLimit: 2000,
    rolldownOptions: { output: { codeSplitting: false } }, // exactly one .js, so every script is under SRI
  },
});
