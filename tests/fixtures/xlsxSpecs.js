// Small specs for every xlsx builder, shared by the test and by the snapshot generator.
const cols = [{ key: 'i', header: '#', type: 'index' }, { key: 'n', header: 'Name', width: 20 }, { key: 'd', header: 'Date', type: 'date' }, { key: 'a', header: 'Amount', type: 'money' }];
const rows = [{ n: 'Ani', d: '2026-05-01', a: 5000 }, { n: 'Karen', d: '2026-05-02', a: 7000 }];
const table = { sheetName: 'Debts', title: 'Club — Debts', subtitle: 'May', totalLabel: 'Total', currencySymbol: '֏', columns: cols, rows };

module.exports = {
  report: { sheetName: 'Rep', title: 'Report', subtitle: 'Sub', columns: cols, rows: rows.map((r, i) => ({ ...r, i: i + 1, g: i ? 'B' : 'A' })), totals: [{ label: 'Sub A', key: 'g', value: 'A' }], grandTotalLabel: 'All' },
  form: { sheetName: 'Form', title: 'Attendance', lines: ['Group: U10'], columns: [{ key: 'n', header: 'Name' }, { key: 'x', header: 'Mon', type: 'blank' }], rows: [{ n: 'Ani' }, { n: 'Karen' }] },
  schedule: { title: 'Timetable', dates: ['Mon', 'Wed'], headers: { coach: 'Coach', group: 'Group' }, blocks: [{ label: '2012', fill: '#cce5ff', groups: [{ coach: 'A. A.', assistant: 'B. B.', name: 'U13', cells: [{ time: '17:00', place: 'Pitch 1' }, { time: '18:00', place: 'Pitch 2' }] }] }] },
  students: { columns: [{ key: 'first_name', header: 'First' }, { key: 'last_name', header: 'Last' }], rows: [{ first_name: 'Ani', last_name: 'Petrosyan' }], charges: { columns: ['student_key', 'amount'], headers: ['Student', 'Amount'], rows: [['Ani Petrosyan', 5000]] } },
  groups: { columns: [{ key: 'n', header: 'Name', type: 'text' }, { key: 'd', header: 'Date', type: 'date' }, { key: 'm', header: 'May', type: 'month' }], emptyText: 'None', labels: { paid: 'Paid', debt: 'Debt' },
    sheets: [{ name: '2012', color: 'FF0E8A43', groups: [{ title: 'U13 · A. A.', rows: [{ n: 'Ani', d: '2012-03-04', m: { mark: 5000, status: 'paid' } }, { n: 'Karen', d: '2012-05-06', m: { mark: 5000, status: 'overdue' }, _inactive: true }] }, { title: 'Empty', rows: [] }] }] },
  salesAnalysis: { title: 'Sales 01/05/26 - 31/05/26', rows: [{ day: '2026-05-03', receipt: '12', code: '001', name: 'Fee', unit: 'pcs', amount: 4000, full: 5000 }] },
  table,
  workbook: { currencySymbol: '֏', sheets: [{ ...table }, { ...table, sheetName: 'Debts' },
    { type: 'matrix', sheetName: 'Matrix', title: 'M', subtitle: 's', labelHeader: 'Item', columns: ['Jan', 'Feb'], rows: [{ section: 'Part' }, { label: 'Students', type: 'number', values: [3, 4], total: 7 }, { label: 'Paid', type: 'money', values: [100, 200], total: 300 }, { label: 'Rate', type: 'percent', values: [0.5, 0.25], total: 0.4 }] },
    { type: 'lessonGrid', sheetName: 'Grid', title: 'G', subtitle: 's', columns: [{ key: 'n', header: 'Name' }, { key: 'amount', header: 'Amount', type: 'money' }], days: [{ key: '2026-05-01', header: '1' }, { key: '2026-05-02', header: '2' }], rows: [{ n: 'Ani', amount: 5000, paid: true, lessons: { '2026-05-01': 1 } }] }] },
};
