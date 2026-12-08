// The read-only caller over a per-user extract (electron/extractRpc.mjs).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { makeService, seed } = require('./helpers');
const { openAdapter } = require('./helpers/extractAdapter');

// A small extract-like file: a seeded club, one debt due on 2026-12-30, and a meta table.
async function makeExtract(metaOverride = {}) {
  const { db, service } = makeService();
  const { studentId } = seed(service);
  db.prepare('DELETE FROM charges').run();
  db.prepare(`INSERT INTO charges (student_id, kind, period, amount, due_date, status) VALUES (?, 'monthly', '2026-12', 5000, '2026-12-30', 'unpaid')`).run(studentId);
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-extract-')), 'extract.db');
  db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
  db.close();
  const adapter = await openAdapter(file);
  const { writeMeta } = await import('../electron/extractMeta.mjs');
  writeMeta(adapter, {
    club_name: 'Test FC', made_at: '2026-12-31T23:59:00', time_zone: 'Asia/Yerevan', report_api: '1', schema_version: '1',
    user_id: '7', username: 'ani', full_name: 'Ani A', is_admin: '1', perms: [], groups: null, ...metaOverride,
  });
  adapter.db.close();
  return file;
}

async function rpcOf(file) {
  const { createExtractRpc } = await import('../electron/extractRpc.mjs');
  return createExtractRpc(await openAdapter(file, { readOnly: true }));
}

test('refuses anything but the 8 report calls', async () => {
  const rpc = await rpcOf(await makeExtract());
  assert.deepEqual(rpc.call('students.save', {}), { ok: false, error: 'READ_ONLY' });
});

test('reads the meta', async () => {
  const rpc = await rpcOf(await makeExtract({ is_admin: '0', perms: ['reports.view'], groups: [2] }));
  assert.equal(rpc.meta.clubName, 'Test FC');
  assert.equal(rpc.meta.reportApi, 1);
  assert.deepEqual(rpc.meta.account, { is_admin: false, perms: ['reports.view'], groups: [2] });
  assert.equal(rpc.meta.user.username, 'ani');
});

test('forbidden without permission', async () => {
  const rpc = await rpcOf(await makeExtract({ is_admin: '0', perms: ['reports.view'] }));
  assert.deepEqual(rpc.call('reports.sheet', { kind: 'salesAnalysis' }), { ok: false, error: 'FORBIDDEN' });
});

test('answers a report call, and unknown kinds are an error result, not a throw', async () => {
  const rpc = await rpcOf(await makeExtract());
  const r = rpc.call('groups.list', {});
  assert.equal(r.ok, true);
  assert.ok(r.data.length >= 1);
  const bad = rpc.call('reports.sheet', { kind: 'nope' });
  assert.equal(bad.ok, false);
  assert.equal(bad.error, 'NOT_FOUND');
});

test('a limited user sees only their groups', async () => {
  const rpc = await rpcOf(await makeExtract({ is_admin: '0', perms: ['reports.view'], groups: [] }));
  const r = rpc.call('reports.sheet', { kind: 'debts' });
  assert.equal(r.ok, true);
  assert.equal(r.data.length, 0);
});

test('meta clock, not host clock or time zone', async () => {
  const file = await makeExtract();
  const out = spawnSync(process.execPath, [path.join(__dirname, 'fixtures', 'extractTz.js'), file], {
    env: { ...process.env, TZ: 'UTC' }, encoding: 'utf8',
  });
  assert.equal(out.status, 0, out.stderr);
  const r = JSON.parse(out.stdout);
  assert.equal(r.tz, 'UTC');
  assert.equal(r.period, '2026-12');
  assert.deepEqual(r.debts, [5000]); // due 12-30: overdue on the extract's 12-31, not on the host's real date
});
