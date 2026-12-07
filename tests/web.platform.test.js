// BL-29 Plan 4 Task 4: platform layer, read-only screens, and the xlsx builders shared with the browser.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const Module = require('node:module');
const ExcelJS = require('exceljs');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

// The builders as they were before the move (commit before Task 4), loaded as CommonJS.
function loadOldXlsx() {
  const src = execFileSync('git', ['show', '7b0fefb:electron/xlsx.js'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 });
  const m = new Module(path.join(root, 'electron', 'xlsx.old.js'));
  m.filename = m.id;
  m.paths = Module._nodeModulePaths(path.join(root, 'electron'));
  m._compile(src, m.filename);
  return m.exports;
}

const dump = async (buf) => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  return wb.worksheets.map((ws) => ({
    name: ws.name,
    cells: ws.getSheetValues().map((r) => (Array.isArray(r) ? r.map((v) => (v instanceof Date ? v.toISOString() : v)) : r)),
  }));
};

const tableSpec = {
  sheetName: 'Debts', title: 'Club — Debts', subtitle: 'May', totalLabel: 'Total', currencySymbol: '֏',
  columns: [{ key: 'i', header: '#', type: 'index' }, { key: 'n', header: 'Name', width: 20 }, { key: 'd', header: 'Date', type: 'date' }, { key: 'a', header: 'Amount', type: 'money' }],
  rows: [{ n: 'Ani', d: '2026-05-01', a: 5000 }, { n: 'Karen', d: '2026-05-02', a: 7000 }],
};
const bookSpec = { currencySymbol: '֏', sheets: [{ ...tableSpec, kind: 'table' }, { ...tableSpec, sheetName: 'Second', kind: 'table' }] };

test('xlsx.mjs builds the same workbook as before (table and workbook kinds)', async () => {
  const oldX = loadOldXlsx();
  const newX = await import('../electron/xlsx.mjs');
  assert.deepEqual(await dump(await newX.buildTable(tableSpec)), await dump(await oldX.buildTable(tableSpec)));
  const a = await dump(await newX.buildWorkbook(bookSpec));
  assert.deepEqual(a, await dump(await oldX.buildWorkbook(bookSpec)));
  assert.deepEqual(a.map((s) => s.name), ['Debts', 'Second']);
});

test('xlsx.js still serves main.js through require(esm), and the shared module has no Node APIs', () => {
  const viaRequire = require('../electron/xlsx');
  for (const k of ['buildReport', 'buildForm', 'buildSchedule', 'buildStudentsTransfer', 'buildGroups', 'buildTable', 'buildSalesAnalysis', 'buildWorkbook']) {
    assert.equal(typeof viaRequire[k], 'function', k);
  }
  const src = read('electron/xlsx.mjs');
  assert.doesNotMatch(src, /require\(|node:|from 'fs'|from 'path'|Buffer\./);
});

test('platform default = electron (window.fc), readOnly false; setPlatform swaps it', async () => {
  const calls = [];
  global.window = { fc: { rpc: (m, p) => (calls.push(['rpc', m, p]), { ok: true }), saveXlsx: (r) => (calls.push(['xlsx', r]), { ok: true }) } };
  // src/ is ESM in a CommonJS package: load the source as a module, with React stubbed (only the hook needs it).
  const code = read('src/platform.js').replace(/from 'react'/, `from 'data:text/javascript,export const useSyncExternalStore=()=>false'`);
  const { platform, setPlatform } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
  const def = platform();
  assert.equal(def.readOnly, false);
  await def.rpc('students.list', { a: 1 });
  await def.saveXlsx({ kind: 'table' });
  assert.deepEqual(calls, [['rpc', 'students.list', { a: 1 }], ['xlsx', { kind: 'table' }]]);
  const web = { rpc() {}, saveXlsx() {}, readOnly: true };
  setPlatform(web);
  assert.equal(platform(), web);
  setPlatform(def);
  delete global.window;
});

test('read-only: the shared screens import useReadOnly and gate the write controls', () => {
  const dash = read('src/pages/Dashboard.jsx');
  assert.match(dash, /import \{ useReadOnly \} from '\.\.\/platform'/);
  assert.match(dash, /canRemind && !readOnly && <DebtorsMessageButton/);
  assert.match(dash, /canRemind && !readOnly && <MessageButton/);
  assert.match(dash, /\{!readOnly && \(\s*<Button[\s\S]{0,120}common\.viewAll/);
  assert.match(dash, /const nav = readOnly \? \(\) => \{\} : navTo/);
  assert.doesNotMatch(dash, /className="list-item click"/);
  const msg = read('src/components/Messenger.jsx');
  assert.match(msg, /import \{ useReadOnly \} from '\.\.\/platform'/);
  assert.match(msg, /if \(!m \|\| readOnly\) return null/);
});

test('report screens and lib go through the platform, not window.fc', () => {
  for (const f of ['src/components/Reports.jsx', 'src/components/ReportExport.jsx', 'src/components/GroupsExport.jsx']) {
    const s = read(f);
    assert.match(s, /platform\(\)\.saveXlsx\(/, f);
    assert.doesNotMatch(s, /window\.fc/, f);
    // They only export; no nav and no write rpc.
    assert.doesNotMatch(s, /\bnav\(/, f);
  }
  const lib = read('src/lib.js');
  assert.match(lib, /platform\(\)\.rpc\(method, params\)/);
  assert.doesNotMatch(lib, /window\.fc\.rpc/);
});
