// BL-29: the export audit sent by the web page must pass the server's schema (report 1..40 chars, params object).
const test = require('node:test');
const assert = require('node:assert/strict');

test('exportAudit: a report without a kind still gets a non-empty name (server minLength 1)', async () => {
  const { exportAudit } = await import('../src/webAudit.mjs');
  assert.deepEqual(exportAudit({ perm: 'reports.excel', from: '2026-12-01', to: '2026-12-31', rows: [[1]] }),
    { report: 'reports.excel', params: { from: '2026-12-01', to: '2026-12-31' } });
  assert.deepEqual(exportAudit({ kind: 'workbook' }), { report: 'workbook', params: {} });
  assert.deepEqual(exportAudit({}), { report: 'report', params: {} });
  assert.equal(exportAudit({ kind: 'x'.repeat(60) }).report.length, 40);
});

test('webXlsx sends the exportAudit fields', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/webXlsx.js'), 'utf8');
  assert.match(src, /exportAudit\(report\)/);
});
