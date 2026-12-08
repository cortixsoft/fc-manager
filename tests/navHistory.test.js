// App-wide Back history (src/navHistory.mjs) and kept-state registry (src/keptRegistry.mjs).
const test = require('node:test');
const assert = require('node:assert');

const e = (page, params = {}) => ({ page, params, kept: {}, scroll: {} });

test('back pops newest first, then null', async () => {
  const { createHistory } = await import('../src/navHistory.mjs');
  const h = createHistory();
  const a = e('a'), b = e('b');
  h.push(a); h.push(b);
  assert.strictEqual(h.canBack(), true);
  assert.strictEqual(h.back(() => true), b);
  assert.strictEqual(h.back(() => true), a);
  assert.strictEqual(h.back(() => true), null);
  assert.strictEqual(h.canBack(), false);
});

test('push ignores the same place as the top', async () => {
  const { createHistory, samePlace } = await import('../src/navHistory.mjs');
  let h = createHistory();
  h.push(e('students')); h.push(e('students'));
  assert.strictEqual(h.size(), 1);
  h = createHistory();
  h.push(e('students', { id: 1 })); h.push(e('students', { id: 2 }));
  assert.strictEqual(h.size(), 2);
  assert.ok(samePlace(e('s', { a: 1, b: 2 }), e('s', { b: 2, a: 1 })));
  assert.ok(samePlace(e('s', { a: 1, x: undefined }), e('s', { a: 1 })));
  assert.ok(!samePlace(e('s'), e('t')));
});

test('stack is capped at max, oldest dropped', async () => {
  const { createHistory } = await import('../src/navHistory.mjs');
  const h = createHistory({ max: 50 });
  for (let i = 0; i < 55; i++) h.push(e('p', { i }));
  assert.strictEqual(h.size(), 50);
  let last;
  for (let x = h.back(() => true); x; x = h.back(() => true)) last = x;
  assert.strictEqual(last.params.i, 5);
});

test('back skips and discards unusable entries', async () => {
  const { createHistory } = await import('../src/navHistory.mjs');
  const h = createHistory();
  const a = e('a'), s7 = e('student', { id: 7 }), b = e('b');
  h.push(a); h.push(s7); h.push(b);
  const usable = x => x.params.id !== 7;
  assert.strictEqual(h.back(usable), b);
  assert.strictEqual(h.back(usable), a);
  assert.strictEqual(h.size(), 0);
});

test('reset empties the stack', async () => {
  const { createHistory } = await import('../src/navHistory.mjs');
  const h = createHistory();
  h.push(e('a'));
  h.reset();
  assert.strictEqual(h.canBack(), false);
  assert.strictEqual(h.back(), null);
});

test('kept registry collects, unregisters and restores', async () => {
  const { createKeptRegistry } = await import('../src/keptRegistry.mjs');
  const r = createKeptRegistry();
  r.register('search', () => 'x');
  const off = r.register('tab', () => 'pay');
  assert.deepStrictEqual(r.collect(), { search: 'x', tab: 'pay' });
  off();
  assert.deepStrictEqual(r.collect(), { search: 'x' });
  r.setRestoring({ search: 'y' });
  assert.strictEqual(r.initial('search', ''), 'y');
  assert.strictEqual(r.initial('tab', 'info'), 'info');
  r.setRestoring(null);
  assert.strictEqual(r.initial('search', ''), '');
});
