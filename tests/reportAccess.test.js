// Shared report permission rules and result filter (electron/reportAccess.mjs).
const test = require('node:test');
const assert = require('node:assert/strict');

const acc = (...perms) => ({ is_admin: false, perms, groups: null });
const base = ['reports.view', 'reports.dashboard'];
const ACCOUNTS = {
  admin: { is_admin: true, perms: [], groups: null },
  base: acc(...base),
  payments: acc(...base, 'payments.view'),
  personal: acc(...base, 'students.personal'),
  sales: acc(...base, 'reports.sales'),
  salesAll: acc(...base, 'reports.salesAll'),
  individual: acc(...base, 'individual.view'),
};

test('reports.sheet salesAnalysis needs reports.sales', async () => {
  const { allowed } = await import('../electron/reportAccess.mjs');
  for (const [name, a] of Object.entries(ACCOUNTS)) {
    const want = name === 'admin' || name === 'sales';
    assert.equal(allowed('reports.sheet', { kind: 'salesAnalysis' }, a), want, name);
    assert.equal(allowed('reports.sheet', { kind: 'other' }, a), true, name);
  }
});

test('dashboard.today.list for everyone needs reports.salesAll', async () => {
  const { allowed } = await import('../electron/reportAccess.mjs');
  for (const [name, a] of Object.entries(ACCOUNTS)) {
    const want = name === 'admin' || name === 'salesAll';
    assert.equal(allowed('dashboard.today.list', { mine: false }, a), want, name);
    assert.equal(allowed('dashboard.today.list', { mine: true }, a), true, name);
  }
});

test('other rules, and methods outside the 8 are refused', async () => {
  const { allowed } = await import('../electron/reportAccess.mjs');
  assert.equal(allowed('groups.list', {}, acc()), true);
  assert.equal(allowed('dashboard.summary', {}, acc()), false);
  assert.equal(allowed('students.list', {}, acc('payments.view')), true);
  assert.equal(allowed('students.list', {}, acc('reports.view')), false);
  assert.equal(allowed('students.save', {}, ACCOUNTS.admin), false);
  assert.equal(allowed('students.get', {}, acc('students.view')), false);
});

test('students.list hides personal data and money', async () => {
  const { filterResult } = await import('../electron/reportAccess.mjs');
  const rows = [{ id: 1, name: 'A', phone: '1', parent_phone: '2', monthly_fee: 5, first_fee: 3 }];
  assert.deepEqual(filterResult('students.list', rows, acc('students.view')), [{ id: 1, name: 'A', phone: null, parent_phone: null, monthly_fee: null, first_fee: null }]);
  assert.deepEqual(filterResult('students.list', rows, acc('students.personal', 'payments.view')), rows);
  assert.equal(filterResult('students.list', rows, ACCOUNTS.admin), rows);
  assert.equal(filterResult('students.list', rows, null), rows);
});

test('individual.sheet nulls package amounts without payments.view', async () => {
  const { filterResult } = await import('../electron/reportAccess.mjs');
  const r = { months: [{ month: '2026-12', rows: [{ id: 1, monthly_fee: 9, overdue: 2, package: { amount: 100, status: 'paid', n: 4 } }, { id: 2, monthly_fee: 1, overdue: 0, package: null }] }] };
  const out = filterResult('individual.sheet', r, ACCOUNTS.base);
  assert.deepEqual(out.months[0].rows[0], { id: 1, monthly_fee: null, overdue: 0, package: { amount: null, status: null, n: 4 } });
  assert.equal(out.months[0].rows[1].package, null);
  assert.equal(filterResult('individual.sheet', r, ACCOUNTS.payments), r);
});

test('reports.list / reports.sheet blank personal fields without students.personal', async () => {
  const { filterResult } = await import('../electron/reportAccess.mjs');
  const rows = [{ name: 'A', phone: '1', parent_phone: '2', total: 7 }];
  for (const m of ['reports.list', 'reports.sheet']) {
    assert.deepEqual(filterResult(m, rows, ACCOUNTS.base), [{ name: 'A', phone: null, parent_phone: null, total: 7 }]);
    assert.equal(filterResult(m, rows, ACCOUNTS.personal), rows);
  }
});

test('dashboard.summary blanks activity meta without students.personal', async () => {
  const { filterResult } = await import('../electron/reportAccess.mjs');
  const r = { activeStudents: 3, activity: [{ id: 1, action: 'student.updated', meta: { changes: [['phone', '1', '2']] } }] };
  assert.deepEqual(filterResult('dashboard.summary', r, ACCOUNTS.base), { activeStudents: 3, activity: [{ id: 1, action: 'student.updated', meta: null }] });
  assert.equal(filterResult('dashboard.summary', r, ACCOUNTS.personal), r);
  assert.equal(filterResult('dashboard.summary', r, ACCOUNTS.admin), r);
  assert.equal(filterResult('dashboard.summary', r, null), r);
});

test('individual.sheet hides the parent phone without students.personal', async () => {
  const { filterResult } = await import('../electron/reportAccess.mjs');
  const r = { months: [{ period: '2026-12', rows: [{ id: 1, parent_phone: '099', monthly_fee: 9, overdue: 0, package: null }] }] };
  const pay = acc(...base, 'payments.view');
  assert.equal(filterResult('individual.sheet', r, pay).months[0].rows[0].parent_phone, null);
  assert.equal(filterResult('individual.sheet', r, pay).months[0].rows[0].monthly_fee, 9);
  assert.equal(filterResult('individual.sheet', r, ACCOUNTS.base).months[0].rows[0].parent_phone, null);
  assert.equal(filterResult('individual.sheet', r, acc(...base, 'payments.view', 'students.personal')), r);
  assert.equal(filterResult('individual.sheet', r, acc(...base, 'students.personal')).months[0].rows[0].parent_phone, '099');
});

test('a user limited to groups may not open the whole-club reports', async () => {
  const { outOfScope, WHOLE_CLUB_METHODS } = await import('../electron/reportAccess.mjs');
  assert.deepEqual(WHOLE_CLUB_METHODS, ['individual.sheet', 'stats.sheet']);
  for (const m of WHOLE_CLUB_METHODS) {
    assert.equal(outOfScope(m, { is_admin: false, perms: base, groups: [1] }), true);
    assert.equal(outOfScope(m, { is_admin: false, perms: base, groups: [] }), true);
    assert.equal(outOfScope(m, { is_admin: false, perms: base, groups: null }), false);
    assert.equal(outOfScope(m, { is_admin: true, perms: [], groups: [1] }), false);
  }
  assert.equal(outOfScope('reports.sheet', { is_admin: false, perms: base, groups: [1] }), false);
});
