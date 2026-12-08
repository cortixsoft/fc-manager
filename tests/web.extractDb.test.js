// BL-29 Plan 4 Task 2: the browser's SQLite WebAssembly answers the 8 report calls exactly as node:sqlite does,
// for every role, and does not depend on the process time zone.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { buildClub } = require('./helpers/extractClub');

const range = { from: '2025-12', to: '2026-11' };
const sheets = [
  { kind: 'debts' }, { kind: 'debts', groupId: 1 },
  { kind: 'feesByGroup', period: '2026-10' }, { kind: 'feesByGroup' },
  { kind: 'discounts', from: '2026-01-01', to: '2026-11-30' },
  { kind: 'attendance', period: '2026-10' }, { kind: 'attendance', period: '2026-11', groupId: 2 },
  { kind: 'joinsLeaves', from: '2025-01-01', to: '2026-11-30' },
  { kind: 'salesAnalysis', from: '2026-06-01', to: '2026-11-30' },
  { kind: 'hdmReceipts', from: '2026-06-01', to: '2026-11-30' },
  { kind: 'groupsSummary', period: '2026-11' }, { kind: 'groupsSummary', period: '2026-10', groupId: 3 },
  { kind: 'missingDocs' }, { kind: 'nope' },
];
const PARAMS = [
  ['dashboard.summary', {}],
  ...[true, false].flatMap((mine) => [{ mine }, { mine, date: 'week' }, { mine, date: '2026-11-19' }]).map((p) => ['dashboard.today.list', p]),
  ...[undefined, 'card', 'transfer'].map((method) => ['reports.list', { method, from: '2025-01-01', to: '2026-12-31' }]),
  ...sheets.map((p) => ['reports.sheet', p]),
  ['stats.sheet', range], ['individual.sheet', range],
  ['students.list', {}], ['students.list', { status: 'active' }], ['students.list', { groupId: 1 }],
  ['students.list', { status: 'active', monthsFrom: '2025-12', monthsTo: '2026-11' }],
  ['groups.list', {}], ['groups.list', { month: '2026-10' }],
  ['students.save', {}], // refused: READ_ONLY
];

async function webRpcOf(file) {
  const { loadSqlite, openExtractDb, createWebRpc } = await import('../web/src/extractDb.mjs');
  const sqlite3 = await loadSqlite();
  const adapter = openExtractDb(sqlite3, new Uint8Array(fs.readFileSync(file)));
  return { rpc: createWebRpc(adapter), adapter };
}

test('web rpc equals app rpc for every role', async () => {
  const { roles } = await buildClub();
  let compared = 0;
  for (const [key, role] of Object.entries(roles)) {
    const file = role.built.path;
    const { rpc, adapter } = await webRpcOf(file);
    assert.deepStrictEqual(rpc.meta, role.rpc.meta, key);
    for (const [method, params] of PARAMS) {
      assert.deepStrictEqual(rpc.call(method, params), role.rpc.call(method, params), `${key} ${method} ${JSON.stringify(params)}`);
      compared++;
    }
    adapter.close();
  }
  assert.equal(compared, Object.keys(roles).length * PARAMS.length);
});

// No BigInt / Uint8Array may reach a report result: node:sqlite would give numbers, so a divergence must fail loudly.
function assertPlainValues(v, where) {
  assert.notEqual(typeof v, 'bigint', where);
  assert.ok(!(v instanceof Uint8Array), where);
  if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) assertPlainValues(x, where + '.' + k);
}

test('web results are real, plain values, and the same under any process time zone', async () => {
  const { roles } = await buildClub();
  const keys = Object.keys(roles);
  const files = keys.map((k) => roles[k].built.path);
  const run = (tz) => spawnSync(process.execPath, [path.join(__dirname, 'fixtures', 'webExtractTz.mjs'), JSON.stringify(files)], {
    env: { ...process.env, TZ: tz, PARAMS: JSON.stringify(PARAMS) }, encoding: 'utf8', maxBuffer: 1 << 28,
  });
  const a = run('Asia/Yerevan');
  const b = run('America/New_York');
  assert.equal(a.status, 0, a.stderr);
  assert.equal(b.status, 0, b.stderr);
  const [ra, rb] = [JSON.parse(a.stdout), JSON.parse(b.stdout)];
  assert.equal(rb.tz, 'America/New_York');
  assert.deepStrictEqual(rb.web, ra.web); // the zone changes nothing
  assert.deepStrictEqual(rb.web, rb.node); // and the web results equal node:sqlite's, per role, under New York time
  const admin = keys.indexOf('admin');
  for (const [i, [method]] of PARAMS.entries()) {
    if (method === 'students.save') continue;
    const r = rb.web[admin][i];
    if (r.ok === false) assert.equal(r.error, 'NOT_FOUND', method); // only the bad report kind
    else assert.ok(r.data && Object.keys(r.data).length > 0, method + ' is empty');
  }
});

test('plain values only, in every result of every role', async () => {
  const { roles } = await buildClub();
  for (const [key, role] of Object.entries(roles)) {
    const { rpc, adapter } = await webRpcOf(role.built.path);
    for (const [method, params] of PARAMS) assertPlainValues(rpc.call(method, params), `${key} ${method}`);
    adapter.close();
  }
});

test('bad bytes are EXTRACT_BAD_DB, and the db is read-only', async () => {
  const { loadSqlite, openExtractDb } = await import('../web/src/extractDb.mjs');
  const sqlite3 = await loadSqlite();
  const junk = new Uint8Array(4096).fill(7);
  assert.throws(() => openExtractDb(sqlite3, junk), /EXTRACT_BAD_DB/);
  assert.throws(() => openExtractDb(sqlite3, new Uint8Array(0)), /EXTRACT_BAD_DB/);
  const { roles } = await buildClub();
  const adapter = openExtractDb(sqlite3, new Uint8Array(fs.readFileSync(roles.admin.built.path)));
  assert.throws(() => adapter.all('DELETE FROM settings'), /readonly|read-only/i);
  adapter.close();
});

test('loadSqlite is once-only: a different locateFile throws', async () => {
  const { loadSqlite } = await import('../web/src/extractDb.mjs');
  const first = await loadSqlite();
  assert.equal(await loadSqlite(), first);
  assert.throws(() => loadSqlite({ locateFile: (n) => n }), /ALREADY_LOADED/);
});
