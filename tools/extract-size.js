// BL-29: how big and slow is the per-user reports extract on real data?
// Usage: node tools/extract-size.js <COPY of club.db>  (never the live file). Prints only sizes and timings.
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { buildExtract } = require('../electron/webExtract');
const { openAdapter } = require('../tests/helpers/extractAdapter');

const ROLES = [
  { key: 'admin', user: { id: 1, username: 'Admin', full_name: 'Admin', is_admin: true, perms: [], groups: null } },
  { key: 'accountant', user: { id: 2, username: 'Accountant', full_name: 'Accountant', is_admin: false,
    perms: ['reports.view', 'reports.dashboard', 'payments.view'], groups: null } },
];
const mb = (n) => (n / 1048576).toFixed(2);
const ms = (t0) => Math.round(performance.now() - t0);

// The 8 report calls the web screens make, each once.
const CALLS = [
  ['dashboard.summary', {}], ['dashboard.today.list', {}], ['reports.list', {}],
  ['reports.sheet', { kind: 'debts' }], ['stats.sheet', { from: '2020-01', to: '2026-12' }],
  ['individual.sheet', { from: '2026-01', to: '2026-12' }], ['groups.list', {}], ['students.list', {}],
];

// Extracts hold club data: always close the databases, then remove the temp folder (with retries:
// Windows releases file locks a moment late).
function removeDir(dir) {
  try {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  } catch {
    console.error(`temp folder not removed: ${dir}`);
  }
}

async function measureRole({ key, user }, src, outDir, createExtractRpc) {
  const outPath = path.join(outDir, `${key}.db`);
  let t0 = performance.now();
  const built = await buildExtract({ snapshotPath: src, user, clubName: 'Size test', now: new Date(), outPath });
  const buildMs = ms(t0);
  const gz = zlib.gzipSync(fs.readFileSync(outPath)).length;
  t0 = performance.now();
  const adapter = await openAdapter(outPath, { readOnly: true });
  try {
    const rpc = createExtractRpc(adapter);
    const openMs = ms(t0);
    t0 = performance.now();
    const results = CALLS.map(([m, p]) => rpc.call(m, p));
    const callsMs = ms(t0);
    const okCount = results.filter((r) => r.ok).length;
    console.log(`${key}: extract ${mb(built.bytes)} MB, gzip ${mb(gz)} MB, build ${buildMs} ms, open ${openMs} ms, 8 calls ${callsMs} ms (${okCount}/8 ok)`);
  } finally {
    adapter.db.close();
  }
}

async function main() {
  const src = process.argv[2];
  if (!src || !fs.existsSync(src)) throw new Error('usage: node tools/extract-size.js <copy-of-club.db>');
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'extract-size-'));
  try {
    const { createExtractRpc } = await import('../electron/extractRpc.mjs');
    console.log(`source: ${mb(fs.statSync(src).size)} MB`);
    for (const role of ROLES) await measureRole(role, src, outDir, createExtractRpc);
  } finally {
    removeDir(outDir);
  }
}

main().catch((e) => { console.error(e.message); process.exit(1); });
