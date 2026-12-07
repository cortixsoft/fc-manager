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

test('web results do not depend on the process time zone', async () => {
  const { roles } = await buildClub();
  const file = roles.admin.built.path;
  const run = (tz) => spawnSync(process.execPath, [path.join(__dirname, 'fixtures', 'webExtractTz.mjs'), file], {
    env: { ...process.env, TZ: tz }, encoding: 'utf8',
  });
  const a = run('Asia/Yerevan');
  const b = run('America/New_York');
  assert.equal(a.status, 0, a.stderr);
  assert.equal(b.status, 0, b.stderr);
  assert.equal(b.stdout, a.stdout);
  assert.ok(a.stdout.length > 1000);
});
