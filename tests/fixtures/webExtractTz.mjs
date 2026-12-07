// Run as a child with a chosen TZ. argv[2] = JSON list of extract files, env PARAMS = JSON [[method, params]].
// Prints { web, node }: every call's result through the WebAssembly adapter and through node:sqlite.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { loadSqlite, openExtractDb, createWebRpc } from '../../web/src/extractDb.mjs';
import { createExtractRpc } from '../../electron/extractRpc.mjs';

const { openAdapter } = createRequire(import.meta.url)('../helpers/extractAdapter.js');
const files = JSON.parse(process.argv[2]);
const params = JSON.parse(process.env.PARAMS);
const sqlite3 = await loadSqlite();
const out = { tz: process.env.TZ, web: [], node: [] };
for (const file of files) {
  const web = createWebRpc(openExtractDb(sqlite3, new Uint8Array(fs.readFileSync(file))));
  const node = createExtractRpc(await openAdapter(file, { readOnly: true }));
  out.web.push(params.map(([m, p]) => web.call(m, p)));
  out.node.push(params.map(([m, p]) => node.call(m, p)));
}
console.log(JSON.stringify(out));
