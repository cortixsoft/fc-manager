const test = require('node:test');
const assert = require('node:assert/strict');
const { makeService, columns } = require('./helpers');
const { newFeeFor } = require('../electron/priceChange');

test('newFeeFor: full price moves to the new price', () => {
  assert.deepEqual(newFeeFor(30000, null, 30000, 25000), { fee: 25000, rule: 'price' });
});

test('newFeeFor: whole 5 % shares scale proportionally', () => {
  assert.deepEqual(newFeeFor(15000, 'half', 30000, 25000), { fee: 12500, rule: 'share' });
  assert.deepEqual(newFeeFor(22500, null, 30000, 25000), { fee: 18750, rule: 'share' });
});

test('newFeeFor: free stays free', () => {
  assert.deepEqual(newFeeFor(0, null, 30000, 25000), { fee: 0, rule: 'free' });
});

test('newFeeFor: other amounts are special and kept', () => {
  assert.deepEqual(newFeeFor(20000, null, 30000, 25000), { fee: 20000, rule: 'special' });
  assert.deepEqual(newFeeFor(15000, 'order', 30000, 25000), { fee: 15000, rule: 'special' });
});

test('newFeeFor: order category is special even at the old price', () => {
  assert.deepEqual(newFeeFor(30000, 'order', 30000, 25000), { fee: 30000, rule: 'special' });
});

test('newFeeFor: above the new price wins over share', () => {
  assert.deepEqual(newFeeFor(27000, null, 30000, 25000), { fee: 27000, rule: 'above' });
});

test('migration v49 creates price_changes', () => {
  const { db } = makeService();
  const cols = columns(db, 'price_changes');
  for (const c of ['kind', 'from_period', 'old_price', 'new_price', 'status', 'summary']) assert.ok(cols.includes(c), c);
});
