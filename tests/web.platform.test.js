// BL-29 Plan 4 Task 4: platform layer, read-only screens, and the xlsx builders shared with the browser.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ExcelJS = require('exceljs');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const dump = require('./fixtures/xlsxDump');
const specs = require('./fixtures/xlsxSpecs');
const snapshot = require('./fixtures/xlsx.snapshot.json'); // made once from the CommonJS builders before the move

const BUILDERS = { report: 'buildReport', form: 'buildForm', schedule: 'buildSchedule', students: 'buildStudentsTransfer', groups: 'buildGroups', salesAnalysis: 'buildSalesAnalysis', table: 'buildTable', workbook: 'buildWorkbook' };

test('xlsx.mjs builds the same workbooks as the old CommonJS builders (every builder kind)', async () => {
  const x = await import('../electron/xlsx.mjs');
  for (const [kind, fn] of Object.entries(BUILDERS)) {
    assert.deepEqual(await dump(ExcelJS, await x[fn](specs[kind])), snapshot[kind], kind);
  }
  assert.deepEqual(snapshot.workbook.map((s) => s.name), ['Debts', 'Debts (2)', 'Matrix', 'Grid']);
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
