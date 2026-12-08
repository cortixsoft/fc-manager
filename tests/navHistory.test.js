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

test('back(isUsable) skips a page no longer allowed (role change) and returns the earlier usable one', async () => {
  const { createHistory } = await import('../src/navHistory.mjs');
  const { usableFor } = await import('../src/navRoute.mjs');
  const h = createHistory();
  const a = e('students'), b = e('payments'), c = e('students', { id: 3 });
  h.push(a); h.push(b); h.push(c);
  const allowed = ['students', 'groups']; // payments was taken away
  assert.strictEqual(h.back(usableFor(allowed)), c);
  assert.strictEqual(h.back(usableFor(allowed)), a);
  assert.strictEqual(h.back(usableFor(allowed)), null);
});

test('toRoute sends a moved Settings tab to its own page; places round-trip', async () => {
  const { toRoute, routeToPlace, placeToRoute } = await import('../src/navRoute.mjs');
  assert.deepStrictEqual(toRoute('settings', { tab: 'club', x: 1 }), { page: 'club', x: 1 });
  assert.deepStrictEqual(toRoute('settings', { tab: 'network' }), { page: 'settings', tab: 'network' });
  const r = { page: 'students', id: 5, from: 'dashboard' };
  assert.deepStrictEqual(routeToPlace(r), { page: 'students', params: { id: 5, from: 'dashboard' } });
  assert.deepStrictEqual(placeToRoute(routeToPlace(r)), r);
});

test('collect skips a getter that throws', async () => {
  const { createKeptRegistry } = await import('../src/keptRegistry.mjs');
  const r = createKeptRegistry();
  r.register('ok', () => 1);
  r.register('bad', () => { throw new Error('x'); });
  assert.deepStrictEqual(r.collect(), { ok: 1 });
});

test('pickAnchor picks the first row below the view top', async () => {
  const { pickAnchor } = await import('../src/scrollKeep.mjs');
  const rows = [{ id: 'a', top: 0, height: 40 }, { id: 'b', top: 40, height: 40 }];
  assert.deepStrictEqual(pickAnchor(rows, 50), { id: 'b', offset: -10 });
  assert.strictEqual(pickAnchor([], 0), null);
});

test('restoreTop follows the anchor row, else the raw position', async () => {
  const { restoreTop } = await import('../src/scrollKeep.mjs');
  const anchor = { id: 'b', offset: -10 };
  assert.strictEqual(restoreTop(anchor, [{ id: 'b', top: 400, height: 40 }], 50), 410);
  assert.strictEqual(restoreTop(anchor, [{ id: 'x', top: 400, height: 40 }], 50), 50);
  assert.strictEqual(restoreTop(null, [], 77), 77);
});

test('restoreReady waits for the anchor row, uses height only without one', async () => {
  const { restoreReady } = await import('../src/scrollKeep.mjs');
  const base = { scrollHeight: 5000, clientHeight: 500, raw: 100, elapsed: 10 };
  const anchor = { id: 'b', offset: 0 };
  assert.strictEqual(restoreReady({ ...base, anchor, anchorRowFound: false }), false);
  assert.strictEqual(restoreReady({ ...base, anchor, anchorRowFound: true }), true);
  assert.strictEqual(restoreReady({ ...base, anchor, anchorRowFound: false, elapsed: 2500 }), true);
  assert.strictEqual(restoreReady({ ...base, anchor: null }), true);
  assert.strictEqual(restoreReady({ ...base, anchor: null, scrollHeight: 300 }), false);
});
