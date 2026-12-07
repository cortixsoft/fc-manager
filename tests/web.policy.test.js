const test = require('node:test');
const assert = require('node:assert');
const { createWebPolicy } = require('../electron/web/policy');

const store = (init = null) => {
  const s = { v: init, saves: 0 };
  return { s, load: () => s.v, save: (o) => { s.v = o; s.saves++; } };
};
const OK = 'https://abc-1.fcmanager.example.com';

test('policy persists and survives a restart (load)', () => {
  const st = store();
  const p = createWebPolicy({ load: st.load, save: st.save });
  assert.deepStrictEqual(p.get(), { enabled: false, address: null, at: null });
  p.set({ enabled: true, address: OK });
  assert.strictEqual(p.get().enabled, true);
  assert.strictEqual(p.get().address, OK);
  assert.ok(Number.isFinite(p.get().at));
  const again = createWebPolicy({ load: st.load, save: st.save });
  assert.deepStrictEqual(again.get(), p.get());
});

test('bad address -> disabled', () => {
  for (const bad of ['http://a.example.com', 'https://a', 'javascript:alert(1)', 'https://a.example.com/x', 'https://A.example.com', '', null, 5]) {
    const st = store();
    const p = createWebPolicy({ load: st.load, save: st.save });
    p.set({ enabled: true, address: bad });
    assert.strictEqual(p.get().enabled, false, String(bad));
    assert.strictEqual(p.get().address, null);
  }
});

test('malformed input is ignored; saves only on change; onChange fires', () => {
  const st = store();
  const p = createWebPolicy({ load: st.load, save: st.save });
  const seen = [];
  const off = p.onChange((v) => seen.push(v));
  p.set(null); p.set({ enabled: 'yes', address: OK }); p.set('x');
  assert.strictEqual(st.s.saves, 0);
  p.set({ enabled: true, address: OK });
  p.set({ enabled: true, address: OK });
  assert.strictEqual(st.s.saves, 1);
  assert.strictEqual(seen.length, 1);
  off();
  p.set({ enabled: false, address: null });
  assert.strictEqual(seen.length, 1);
  assert.strictEqual(st.s.saves, 2);
});

test('a throwing listener or save never breaks set', () => {
  const p = createWebPolicy({ load: () => null, save: () => { throw new Error('disk'); } });
  p.onChange(() => { throw new Error('x'); });
  p.set({ enabled: true, address: OK });
  assert.strictEqual(p.get().enabled, true);
});

test('a damaged saved policy loads as disabled', () => {
  const p = createWebPolicy({ load: () => ({ enabled: true, address: 'http://evil.com' }), save() {} });
  assert.strictEqual(p.get().enabled, false);
});
