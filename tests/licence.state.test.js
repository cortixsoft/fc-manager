const test = require('node:test');
const assert = require('node:assert/strict');
const { keyPayload, activationPayload } = require('./helpers/licenceKeys');
const { evaluate, isLocked } = require('../electron/licence/state');

const M = 'a'.repeat(64);
const NOW = '2026-12-09';
const act = (licence = {}, over = {}) => activationPayload({ machineId: M, activatedAt: '2026-12-07', ...over }, keyPayload(licence));
const ev = (activation, over = {}) => evaluate({ activation, machineId: M, now: NOW, lastSeen: NOW, lastOnline: '2026-12-09T08:00:00.000Z', ...over });
const daysAgo = (n) => new Date(Date.UTC(2026, 11, 9 - n, 8)).toISOString();

test('lifetime with * is licensed and carries features *', () => {
  const s = ev(act());
  assert.equal(s.status, 'licensed');
  assert.equal(s.features, '*');
  assert.equal(s.validUntil, null);
  assert.equal(s.club, 'Pyunik');
  assert.equal(s.type, 'lifetime');
});

test('a term not ending soon is licensed; on its last day it is a warning', () => {
  assert.equal(ev(act({ type: 'term', validUntil: '2027-12-09' })).status, 'licensed');
  assert.equal(ev(act({ type: 'term', validUntil: NOW })).status, 'warning');
});

test('a term that ended yesterday is readonly', () => {
  const s = ev(act({ type: 'term', validUntil: '2026-12-08' }));
  assert.equal(s.status, 'readonly');
  assert.deepEqual(s.warnings, ['EXPIRED']);
});

test('a term ending in 5 days is a warning, in 8 days is not', () => {
  const s = ev(act({ type: 'term', validUntil: '2026-12-14' }));
  assert.equal(s.status, 'warning');
  assert.deepEqual(s.warnings, ['ENDS_SOON']);
  assert.equal(ev(act({ type: 'term', validUntil: '2026-12-17' })).status, 'licensed');
});

test('a different machine id is unactivated', () => {
  assert.equal(ev(act({}, { machineId: 'b'.repeat(64) })).status, 'unactivated');
});

test('no activation is none', () => {
  const s = ev(null);
  assert.equal(s.status, 'none');
  assert.deepEqual(s.features, []);
});

test('the clock set back (now earlier than lastSeen) is readonly with CLOCK_BACK', () => {
  const s = ev(act(), { now: '2026-12-01', lastSeen: '2026-12-09' });
  assert.equal(s.status, 'readonly');
  assert.deepEqual(s.warnings, ['CLOCK_BACK']);
});

test('offline: 25 days warns, 31 days is readonly, never online counts from the activation date', () => {
  assert.equal(ev(act(), { lastOnline: daysAgo(25) }).status, 'warning');
  assert.deepEqual(ev(act(), { lastOnline: daysAgo(25) }).warnings, ['OFFLINE_SOON']);
  assert.equal(ev(act(), { lastOnline: daysAgo(30) }).status, 'warning');
  const long = ev(act(), { lastOnline: daysAgo(31) });
  assert.equal(long.status, 'readonly');
  assert.deepEqual(long.warnings, ['OFFLINE_TOO_LONG']);
  assert.equal(ev(act(), { lastOnline: null }).status, 'licensed'); // activated 2 days ago
  assert.equal(ev(act({}, { activatedAt: '2026-10-01' }), { lastOnline: null }).status, 'readonly');
});

test('a lifetime licence also goes readonly after a long time offline', () => {
  assert.equal(ev(act(), { lastOnline: daysAgo(400) }).status, 'readonly');
});

test('limits are passed through, null = unlimited', () => {
  const s = ev(act({ maxPcs: 3, maxStudents: null }));
  assert.equal(s.maxPcs, 3);
  assert.equal(s.maxStudents, null);
});

test('isLocked: a listed id is open, a missing one is locked, * opens any id, unknown ids in the list are ignored', () => {
  const o = { enforce: true };
  const listed = ev(act({ features: ['schedule', 'nonsense', 7] }));
  assert.deepEqual(listed.features, ['schedule', 'nonsense']);
  assert.equal(isLocked(listed, 'schedule', o), false);
  assert.equal(isLocked(listed, 'automations', o), true);
  assert.equal(isLocked(ev(act()), 'brand_new_feature', o), false);
});

test('isLocked: everything is locked when not licensed, readonly or unactivated (enforcing)', () => {
  const o = { enforce: true };
  assert.equal(isLocked(ev(null), 'schedule', o), true);
  assert.equal(isLocked(ev(act({}, { machineId: 'b'.repeat(64) })), 'schedule', o), true);
  assert.equal(isLocked(ev(act({ type: 'term', validUntil: '2026-01-01' })), 'schedule', o), true);
});

test('isLocked is always false while enforcement is off (the default in release A)', () => {
  assert.equal(isLocked(ev(null), 'schedule'), false);
  assert.equal(isLocked(ev(act({ features: [] })), 'schedule'), false);
});
