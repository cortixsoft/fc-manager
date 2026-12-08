// What the web page tells the server about an Excel export (POST /api/audit): the report's name (1..40 characters,
// as the server requires) and its period. Never cell data.
export function exportAudit(report) {
  const name = String((report && (report.kind || report.perm)) || 'report').slice(0, 40) || 'report';
  const params = {};
  if (report && typeof report.from === 'string') params.from = report.from.slice(0, 32);
  if (report && typeof report.to === 'string') params.to = report.to.slice(0, 32);
  return { report: name, params };
}
