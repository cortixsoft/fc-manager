// The shared report queries module (electron/reportQueries.mjs): browser-safe, and the 8 report methods.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', 'electron');
const EIGHT = ['dashboard.summary', 'dashboard.today.list', 'reports.list', 'reports.sheet', 'stats.sheet', 'individual.sheet', 'groups.list', 'students.list'];

// reportQueries.mjs and every .mjs it imports, followed recursively.
function sharedFiles(entry, seen = new Set()) {
  if (seen.has(entry)) return seen;
  seen.add(entry);
  const src = fs.readFileSync(path.join(dir, entry), 'utf8');
  for (const m of src.matchAll(/from '\.\/([\w.]+\.mjs)'/g)) sharedFiles(m[1], seen);
  return seen;
}

test('shared modules import nothing from Node', () => {
  const files = [...new Set(['reportQueries.mjs', 'reportAccess.mjs', 'extractRpc.mjs', 'extractMeta.mjs'].flatMap((f) => [...sharedFiles(f)]))];
  assert.ok(files.length >= 4, `followed the imports: ${files.join(', ')}`);
  for (const f of files) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.ok(!/\brequire\(/.test(src), `${f} uses require(`);
    assert.ok(!/from 'node:/.test(src), `${f} imports node:`);
    assert.ok(!/from '(fs|net|crypto|path|electron)'/.test(src), `${f} imports a Node module`);
  }
});

test('exports the report API', async () => {
  const { REPORT_METHODS, REPORT_API, createReportQueries } = await import('../electron/reportQueries.mjs');
  assert.deepEqual([...REPORT_METHODS].sort(), [...EIGHT].sort());
  assert.equal(REPORT_API, 1);
  const fakeDb = { all: () => [], one: () => undefined };
  assert.deepEqual(Object.keys(createReportQueries(fakeDb)).sort(), [...EIGHT].sort());
});

test('an unknown report kind is refused with NOT_FOUND through the service', () => {
  const { makeService } = require('./helpers');
  const { service } = makeService();
  const r = service.call('reports.sheet', { kind: 'nope' });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'NOT_FOUND');
});

test('the holidays and ՀԴՄ line modules keep the names their old files exported', () => {
  const holidays = require('../electron/holidays');
  assert.deepEqual(Object.keys(holidays).sort(), ['feeShares', 'freeHalves', 'parseHolidays']);
  assert.deepEqual(holidays.feeShares([{ from: '2026-12-15', to: '2027-01-15' }]), { '2026-12': 50, '2027-01': 50 });
  const hdm = require('../electron/hdm');
  assert.equal(hdm.lineFor(hdm.DEFAULTS, { champ: true }).code, '1.7.7');
  assert.equal(hdm.DEFAULTS.unit, 'ամիս');
});
