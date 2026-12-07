// BL-29 QA F1: the status reply's web policy must reach main.js (onWebPolicy), like the copies policy (onPolicy).
const test = require('node:test');
const assert = require('node:assert/strict');
const { createTelemetry } = require('../electron/telemetry/runtime');

test('createTelemetry hands onWebPolicy (and onPolicy) to the sender', () => {
  const cfg = { pcId: 'pc-1', telemetry: { token: 'tok', installSecret: 'S'.repeat(40), role: 'host', clubHostId: 'club-1' } };
  let given = null;
  const t = createTelemetry({
    appVersion: '1', url: 'https://x.example', getConfig: () => cfg, saveConfig: () => {},
    createSender: (opts) => { given = opts; return { start() {}, async stop() {}, state: () => ({}) }; },
    setTimer: () => ({}), clearTimer: () => {},
    gen: { uuid: () => 'pc-1', secret: () => 'N'.repeat(40) },
  });
  const q = { push() {}, size: () => ({ rows: 0, bytes: 0 }), clear() {}, flush() {} };
  const seen = [];
  const onWebPolicy = (p) => seen.push(p);
  const onPolicy = () => {};
  t.start({ role: 'host', makeQueue: () => q, identityExtra: () => ({ clubHostId: 'club-1', clubName: 'C' }), onPolicy, onWebPolicy });
  assert.ok(given, 'sender built');
  assert.equal(given.onPolicy, onPolicy);
  assert.equal(given.onWebPolicy, onWebPolicy);
});
