// Run as a child with a chosen TZ: prints every report result of the extract (argv[2]) via the WebAssembly adapter.
import fs from 'node:fs';
import { loadSqlite, openExtractDb, createWebRpc } from '../../web/src/extractDb.mjs';
import { REPORT_METHODS } from '../../electron/reportQueries.mjs';

const rpc = createWebRpc(openExtractDb(await loadSqlite(), new Uint8Array(fs.readFileSync(process.argv[2]))));
const params = { 'dashboard.today.list': { mine: false, date: 'week' }, 'reports.list': { from: '2025-01-01', to: '2026-12-31' },
  'reports.sheet': { kind: 'debts' }, 'stats.sheet': { from: '2025-12', to: '2026-11' }, 'individual.sheet': { from: '2025-12', to: '2026-11' } };
const out = {};
for (const m of REPORT_METHODS) out[m] = rpc.call(m, params[m] || {});
out.attendance = rpc.call('reports.sheet', { kind: 'attendance', period: '2026-10' });
out.joins = rpc.call('reports.sheet', { kind: 'joinsLeaves', from: '2025-01-01', to: '2026-11-30' });
console.log(JSON.stringify(out));
