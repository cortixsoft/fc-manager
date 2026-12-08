// The service takes "now" from an injected clock, so a report can run at an extract's moment.
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeService, ok, seed } = require('./helpers');

const FIXED = () => new Date(2025, 2, 15, 10, 0); // 2025-03-15

function setup(clock) {
  const { service, db } = makeService({}, clock);
  const { studentId } = seed(service);
  db.prepare('DELETE FROM charges').run();
  const add = db.prepare(`INSERT INTO charges (student_id, kind, period, amount, due_date, status) VALUES (?, 'monthly', ?, ?, ?, 'unpaid')`);
  add.run(studentId, '2025-02', 1000, '2025-03-10'); // overdue on 2025-03-15
  add.run(studentId, '2025-03', 2000, '2025-03-20'); // not yet due on 2025-03-15
  return service;
}

test('report handlers use the injected clock', () => {
  const service = setup(FIXED);
  const summary = ok(service.call('dashboard.summary', {}));
  assert.equal(summary.collections.at(-1).period, '2025-03');
  assert.equal(summary.monthlyThisPeriod.count, 1);
  assert.equal(summary.overdue.total, 1000);

  const debts = ok(service.call('reports.sheet', { kind: 'debts' }));
  assert.equal(debts.length, 1);
  assert.equal(debts[0].debt, 1000);
});

test('without a clock the service still uses real time', () => {
  const service = setup();
  const summary = ok(service.call('dashboard.summary', {}));
  assert.notEqual(summary.collections.at(-1).period, '2025-03');
  const debts = ok(service.call('reports.sheet', { kind: 'debts' }));
  assert.equal(debts[0].debt, 3000);
});
