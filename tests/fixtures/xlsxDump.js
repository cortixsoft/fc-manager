// Reads a workbook back into plain data (sheet names, state, cell values, number formats) for comparing.
module.exports = async (ExcelJS, buf) => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  return wb.worksheets.map((ws) => {
    const cells = [];
    ws.eachRow({ includeEmpty: false }, (row, r) => row.eachCell({ includeEmpty: false }, (c, col) => {
      const v = c.value instanceof Date ? c.value.toISOString() : c.value;
      cells.push([r, col, v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v, c.numFmt || null]);
    }));
    return { name: ws.name, state: ws.state, merges: Object.keys(ws.model.merges ? ws._merges || {} : {}).sort(), cells };
  });
};
