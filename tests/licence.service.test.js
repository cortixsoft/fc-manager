const test = require('node:test');
const assert = require('node:assert/strict');
const { makeService, ok, seed } = require('./helpers');

const slot = (groupId) => ({ groupId, weekday: 1, start: '17:00', end: '18:30', pitch: 'Դաշտ 1', note: '' });
const state = (over = {}) => ({ status: 'licensed', features: '*', maxPcs: null, maxStudents: null, warnings: [], ...over });
// An enforcing service whose licence state can be changed during the test.
const make = (initial, enforce = true) => {
  const box = { state: initial };
  const r = makeService({}, undefined, { licence: () => box.state, licenceEnforce: enforce });
  return { ...r, box };
};
const student = (groupId, n) => ({ first_name: `Ա${n}`, last_name: 'Տ', group_id: groupId, monthly_fee: 30000, status: 'active', join_date: '2026-01-01' });

test('a locked feature: its methods return FEATURE_LOCKED and its data is kept', () => {
  const { service, box } = make(state());
  const { regular, studentId } = seed(service);
  ok(service.call('schedule.saveBase', slot(regular)));
  box.state = state({ features: [] });
  assert.equal(service.call('schedule.get', { dates: ['2026-12-07'] }).error, 'FEATURE_LOCKED');
  assert.equal(service.call('schedule.saveBase', slot(regular)).error, 'FEATURE_LOCKED');
  box.state = state({ features: ['schedule'] });
  assert.equal(ok(service.call('students.get', { id: studentId })).training.length, 1);
});

test('a feature listed in the licence works; * unlocks a feature id added later; unknown ids are ignored', () => {
  const { service, box } = make(state({ features: ['schedule', 'nonsense'] }));
  const { regular } = seed(service);
  ok(service.call('schedule.saveBase', slot(regular)));
  box.state = state({ features: '*' });
  ok(service.call('schedule.saveBase', slot(regular)));
});

test('admin switch-off and licence lock are different refusals', () => {
  const { service, box } = make(state());
  ok(service.call('features.set', { id: 'schedule', on: false }));
  assert.equal(service.call('schedule.get', { dates: ['2026-12-07'] }).error, 'FEATURE_OFF');
  box.state = state({ features: [] });
  assert.equal(service.call('schedule.get', { dates: ['2026-12-07'] }).error, 'FEATURE_OFF'); // the admin's choice is checked first
});

test('core methods are never locked, whatever the licence says', () => {
  const { service } = make({ status: 'none', features: [], warnings: [] });
  seed(service);
  assert.ok(ok(service.call('students.list', {})).length >= 1);
  ok(service.call('groups.save', { name: 'B', monthly_fee: 1, championship: 0 }));
});

test('readonly status: writes return LICENCE_READONLY, reads and sign-in work', () => {
  const { service, box } = make(state());
  const { regular } = seed(service);
  box.state = state({ status: 'readonly' });
  assert.equal(service.call('groups.save', { name: 'Z', monthly_fee: 1, championship: 0 }).error, 'LICENCE_READONLY');
  assert.equal(service.call('students.save', student(regular, 9)).error, 'LICENCE_READONLY');
  assert.ok(ok(service.call('students.list', {})).length >= 1);
  assert.equal(service.call('licence.status').ok, true);
  assert.equal(service.call('settings.get').ok, true);
});

test('student limit: at the limit exactly is allowed, one more is refused, null means unlimited', () => {
  const { service, box } = make(state({ maxStudents: 3 }));
  const regular = ok(service.call('groups.save', { name: 'A', monthly_fee: 30000, championship: 0 })).id;
  for (let i = 1; i <= 3; i++) ok(service.call('students.save', student(regular, i)));
  assert.equal(service.call('students.save', student(regular, 4)).error, 'LICENCE_LIMIT_STUDENTS');
  const first = ok(service.call('students.list', {}))[0];
  ok(service.call('students.save', { ...student(regular, 1), id: first.id, version: first.version })); // editing is not creating
  box.state = state({ maxStudents: null });
  ok(service.call('students.save', student(regular, 5)));
});

test('with enforcement off nothing is refused', () => {
  const { service } = make({ status: 'readonly', features: [], maxStudents: 0, warnings: [] }, false);
  const { regular } = seed(service);
  ok(service.call('schedule.saveBase', slot(regular)));
  ok(service.call('students.save', student(regular, 7)));
});

test('settings.get lists the locked feature ids; licence.status gives the state to every signed-in user', () => {
  const { service, box } = make(state({ features: [] }));
  assert.deepEqual(ok(service.call('settings.get')).licenceLocked, ['schedule']);
  box.state = state();
  assert.deepEqual(ok(service.call('settings.get')).licenceLocked, []);
  const st = ok(service.call('licence.status'));
  assert.equal(st.status, 'licensed');
  assert.equal(st.enforce, true);
});

test('the default service (no licence option) behaves exactly as before', () => {
  const { service } = makeService();
  const { regular } = seed(service);
  ok(service.call('schedule.saveBase', slot(regular)));
  assert.equal(ok(service.call('settings.get')).licenceLocked, undefined);
});
