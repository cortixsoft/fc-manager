// Web user tick: who may be ticked, and the status line under it. Pure helpers (src/webUser.mjs) + the texts.
const test = require('node:test');
const assert = require('node:assert/strict');

const load = () => import('../src/webUser.mjs');
const on = { enabled: true };
const user = (o) => ({ active: true, is_admin: false, perms: [], ...o });

test('canTickWeb: admin, reports.view and reports.dashboard may; others, inactive and policy off may not', async () => {
  const { canTickWeb } = await load();
  assert.equal(canTickWeb(user({ is_admin: true }), on), true);
  assert.equal(canTickWeb(user({ perms: ['reports.view'] }), on), true);
  assert.equal(canTickWeb(user({ perms: ['reports.dashboard'] }), on), true);
  assert.equal(canTickWeb(user({ perms: ['students.view'] }), on), false);
  assert.equal(canTickWeb(user({ is_admin: true, active: false }), on), false);
  assert.equal(canTickWeb(user({ is_admin: true }), { enabled: false }), false);
  assert.equal(canTickWeb(user({ is_admin: true }), null), false);
});

const t = (k, v) => k + (v ? JSON.stringify(v) : '');
const NOW = Date.UTC(2026, 11, 7, 12);
const DAY = 86400000;

test('webUserStatusText: each state and an expired invite', async () => {
  const { webUserStatusText } = await load();
  assert.equal(webUserStatusText({ state: 'invited', inviteExpiresAt: NOW + DAY }, NOW, t), 'web.stateInvited');
  assert.equal(webUserStatusText({ state: 'invited', inviteExpiresAt: NOW - 1 }, NOW, t), 'web.stateExpired');
  assert.match(webUserStatusText({ state: 'active', acceptedAt: NOW - DAY }, NOW, t), /^web\.stateActive\{"date":"\d\d\/\d\d\/\d{4}"\}$/);
  assert.equal(webUserStatusText({ state: 'refused' }, NOW, t), 'web.stateRefused');
  assert.equal(webUserStatusText({ state: 'removed' }, NOW, t), '');
  assert.equal(webUserStatusText(null, NOW, t), '');
});

test('webTicked: only invited, active and refused rows count as ticked', async () => {
  const { webTicked } = await load();
  for (const s of ['invited', 'active', 'refused']) assert.equal(webTicked({ state: s }), true);
  assert.equal(webTicked({ state: 'removed' }), false);
  assert.equal(webTicked(null), false);
});

const KEYS = ['web.user', 'web.userHint', 'web.notEligible', 'web.saveFirst', 'web.validUntil', 'web.stateInvited', 'web.stateActive',
  'web.stateRefused', 'web.stateExpired', 'web.reset', 'web.resetTitle', 'web.resetText', 'web.removeTitle', 'web.removeText',
  'web.offlineNote', 'web.copy', 'web.copied', 'web.copyManual', 'web.loadFailed', 'web.badge', 'web.link', 'web.qr', 'web.invited', 'web.removed',
  'error.WEB_OFF', 'error.WEB_NOT_ELIGIBLE',
  'activity.web.invite', 'activity.web.reset', 'activity.web.remove', 'activity.web.key_ok', 'activity.web.key_refused',
  'activity.web.login', 'activity.web.login_fail', 'activity.web.login_new_device', 'activity.web.logout', 'activity.web.export',
  'activity.web.print', 'activity.web.extract_fetched', 'activity.web.password_changed', 'activity.web.enroll_fail',
  'activity.web.invite_accepted', 'activity.web.enrolled'];

test('every new locale key exists in both en and hy', async () => {
  const { dictionaries } = await import('../electron/locales.mjs');
  for (const lang of ['en', 'hy']) for (const k of KEYS) assert.ok(dictionaries[lang][k], `${lang} ${k}`);
  assert.match(dictionaries.en['web.validUntil'], /\{date\}/);
  assert.match(dictionaries.hy['web.validUntil'], /\{date\}/);
  assert.match(dictionaries.hy['web.stateActive'], /\{date\}/);
});

test('placeholders: {name} and {date} are in both languages', async () => {
  const { dictionaries } = await import('../electron/locales.mjs');
  for (const lang of ['en', 'hy']) {
    assert.match(dictionaries[lang]['web.removeText'], /\{name\}/, lang);
    assert.match(dictionaries[lang]['web.validUntil'], /\{date\}/, lang);
    assert.match(dictionaries[lang]['web.stateActive'], /\{date\}/, lang);
  }
});

test('mayTickWeb: the host eligible flag wins, canTickWeb is the fallback', async () => {
  const { mayTickWeb } = await load();
  const admin = user({ is_admin: true });
  assert.equal(mayTickWeb({ eligible: false }, admin, on), false);
  assert.equal(mayTickWeb({ eligible: true }, user(), on), true);
  assert.equal(mayTickWeb(null, admin, on), true);
  assert.equal(mayTickWeb({ eligible: true }, admin, { enabled: false }), false);
});

test('Activity log: web.* actions are in the users section of activity.list', async () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../electron/service.js'), 'utf8');
  assert.match(src, /users: \['auth\.%', 'user\.%', 'role\.%', 'web\.%'\]/);
});
