// Web page export: builds the workbook in the browser with the same builders as the desktop app
// and downloads it. Loaded only by the web entry, so exceljs stays out of the desktop bundle.
import * as x from '../electron/xlsx.mjs';
import { exportAudit } from './webAudit.mjs';

const BUILDERS = {
  form: x.buildForm, schedule: x.buildSchedule, students: x.buildStudentsTransfer, groups: x.buildGroups,
  table: x.buildTable, salesAnalysis: x.buildSalesAnalysis, workbook: x.buildWorkbook,
};
const MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export function makeWebSaveXlsx({ onExport } = {}) {
  return async (report) => {
    try {
      const build = BUILDERS[report.kind] || x.buildReport;
      const blob = new Blob([await build(report)], { type: MIME });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = report.defaultName || 'report.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      // The file is already saved; a failing audit must not turn that into an error.
      try {
        const a = exportAudit(report);
        Promise.resolve(onExport?.('export', a.report, a.params)).catch(() => {});
      } catch {
        /* audit only */
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: 'EXPORT_FAILED', detail: err.message };
    }
  };
}
