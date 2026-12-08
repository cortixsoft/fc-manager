// Web users: invite links, reset, remove (row + activity log together), the list sent to the server.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { openDatabase } = require('../electron/db');
const { createService } = require('../electron/service');
const { createWebUsers, listForSync, INVITE_MS } = require('../electron/web/users');

const ADDRESS = 'https://club.example.com';
const crypt = { encrypt: (s) => 'enc:' + Buffer.from(s).toString('base64'), decrypt: (s) => Buffer.from(s.slice(4), 'base64').toString() };

function setup({ enabled = true, clock = { t: 1_800_000_000_000 } } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-webusers-'));
  const db = openDatabase(path.join(dir, 'test.db'));
  const policy = { enabled, get: () => ({ enabled: policy.enabled, address: ADDRESS, at: 1 }) };
  const service = createService(db, { getWebPolicy: () => policy, crypt });
  const call = (m, p, ctx) => service.call(m, p, ctx);
  const admin = call('users.save', { username: 'admin', password: 'admin1', perms: [] });
  assert.ok(admin.ok);
  const ctx = { token: call('auth.login', { username: 'admin', password: 'admin1' }).result.token };
  const mk = (username, perms, extra = {}) => call('users.save', { username, password: 'pw1234', perms, ...extra }, ctx).result.id;
  return { db, policy, service, call: (m, p) => call(m, p, ctx), mk, clock };
}

test('invite makes a link with id and #secret, 7 days, resetCount 1', () => {
  const { db, call, mk } = setup();
  const uid = mk('boss', ['reports.dashboard', 'reports.view']);
  const before = Date.now();
  const r = call('webUsers.invite', { userId: uid });
  assert.ok(r.ok, JSON.stringify(r));
  assert.match(r.result.link, /^https:\/\/club\.example\.com\/invite\/[A-Za-z0-9_-]{22}#[A-Za-z0-9_-]{43}$/);
  assert.ok(Math.abs(r.result.expiresAt - (before + INVITE_MS)) < 5000);
  const row = db.prepare('SELECT * FROM web_users WHERE user_id = ?').get(uid);
  assert.equal(row.reset_count, 1);
  assert.equal(row.state, 'invited');
  assert.equal(db.prepare("SELECT COUNT(*) n FROM activity_log WHERE action = 'web.invite' AND details = 'boss'").get().n, 1);
  assert.deepEqual(call('webUsers.link', { userId: uid }).result, r.result);
});

test('reset makes a new link and resetCount 2, old link no longer returned', () => {
  const { db, call, mk } = setup();
  const uid = mk('boss', ['reports.dashboard', 'reports.view']);
  const a = call('webUsers.invite', { userId: uid }).result;
  const b = call('webUsers.invite', { userId: uid }).result;
  assert.notEqual(a.link, b.link);
  assert.equal(db.prepare('SELECT reset_count FROM web_users WHERE user_id = ?').get(uid).reset_count, 2);
  assert.equal(call('webUsers.link', { userId: uid }).result.link, b.link);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM activity_log WHERE action = 'web.reset'").get().n, 1);
});

test('secret stored encrypted (enc: prefix), never in list()', () => {
  const { db, call, mk } = setup();
  const uid = mk('boss', ['reports.dashboard', 'reports.view']);
  const { link } = call('webUsers.invite', { userId: uid }).result;
  const secret = link.split('#')[1];
  const stored = db.prepare('SELECT invite_secret FROM web_users WHERE user_id = ?').get(uid).invite_secret;
  assert.ok(stored.startsWith('enc:'));
  assert.ok(!stored.includes(secret));
  const list = call('webUsers.list').result;
  assert.ok(!JSON.stringify(list).includes(secret));
  assert.ok(!JSON.stringify(list).includes('invite_secret'));
  const me = list.find((x) => x.userId === uid);
  assert.equal(me.state, 'invited');
  assert.equal(me.eligible, true);
});

test('not eligible gives WEB_NOT_ELIGIBLE', () => {
  const { call, mk, db } = setup();
  const plain = mk('clerk', ['students.view']);
  assert.equal(call('webUsers.invite', { userId: plain }).error, 'WEB_NOT_ELIGIBLE');
  assert.equal(call('webUsers.list').result.find((x) => x.userId === plain).eligible, false);
  const off = mk('off', ['reports.dashboard', 'reports.view'], { active: false });
  assert.equal(call('webUsers.invite', { userId: off }).error, 'WEB_NOT_ELIGIBLE');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM web_users').get().n, 0);
});

test('dashboard right is enough, admin is eligible', () => {
  const { call, mk } = setup();
  assert.ok(call('webUsers.invite', { userId: mk('dash', ['reports.dashboard']) }).ok);
  assert.ok(call('webUsers.invite', { userId: 1 }).ok);
});

test('web off gives WEB_OFF', () => {
  const { call, mk, policy } = setup({ enabled: false });
  const uid = mk('boss', ['reports.dashboard', 'reports.view']);
  assert.equal(call('webUsers.invite', { userId: uid }).error, 'WEB_OFF');
  policy.enabled = true;
  call('webUsers.invite', { userId: uid });
  policy.enabled = false;
  assert.equal(call('webUsers.link', { userId: uid }).result.link, null);
});

test('webUsers methods are for admins only', () => {
  const { service, mk, call } = setup();
  mk('clerk', ['reports.view']);
  const token = service.call('auth.login', { username: 'clerk', password: 'pw1234' }).result.token;
  assert.equal(service.call('webUsers.list', {}, { token }).error, 'FORBIDDEN');
  assert.equal(service.call('webUsers.invite', { userId: 1 }, { token }).error, 'FORBIDDEN');
  assert.ok(call('webUsers.list').ok);
});

test('remove gives state removed and an activity row; a removed user can be invited again', () => {
  const { db, call, mk } = setup();
  const uid = mk('boss', ['reports.dashboard', 'reports.view']);
  call('webUsers.invite', { userId: uid });
  assert.deepEqual(call('webUsers.remove', { userId: uid }).result, { ok: true });
  const row = db.prepare('SELECT * FROM web_users WHERE user_id = ?').get(uid);
  assert.equal(row.state, 'removed');
  assert.equal(row.invite_secret, null);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM activity_log WHERE action = 'web.remove' AND details = 'boss'").get().n, 1);
  assert.equal(call('webUsers.link', { userId: uid }).result.link, null);
  // removing twice logs nothing more
  call('webUsers.remove', { userId: uid });
  assert.equal(db.prepare("SELECT COUNT(*) n FROM activity_log WHERE action = 'web.remove'").get().n, 1);
  call('webUsers.invite', { userId: uid });
  assert.equal(db.prepare("SELECT COUNT(*) n FROM activity_log WHERE action = 'web.invite'").get().n, 2);
  assert.equal(db.prepare('SELECT reset_count FROM web_users WHERE user_id = ?').get(uid).reset_count, 2);
});

test('a failing activity log leaves neither the row change nor the log (one transaction)', () => {
  const { db, call, mk } = setup();
  const uid = mk('boss', ['reports.dashboard', 'reports.view']);
  call('webUsers.invite', { userId: uid });
  const boom = () => { throw new Error('boom'); };
  const policy = { get: () => ({ enabled: true, address: ADDRESS }) };
  const AppError = class extends Error {};
  const mod = createWebUsers({ db, crypt, policy, log: boom, AppError, eligible: () => true });
  const logsBefore = db.prepare('SELECT COUNT(*) n FROM activity_log').get().n;
  assert.throws(() => mod.methods['webUsers.remove']({ userId: uid }, {}), /boom/);
  assert.equal(db.prepare('SELECT state FROM web_users WHERE user_id = ?').get(uid).state, 'invited');
  assert.throws(() => mod.methods['webUsers.invite']({ userId: uid }, {}), /boom/);
  assert.equal(db.prepare('SELECT reset_count FROM web_users WHERE user_id = ?').get(uid).reset_count, 1);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM activity_log').get().n, logsBefore);
  assert.equal(db.isTransaction, false);
});

test('listForSync maps states and sends removed for a deactivated user and for a user who lost reports rights', () => {
  const { db, call, mk, service } = setup();
  const a = mk('inv', ['reports.dashboard', 'reports.view']);
  const b = mk('act', ['reports.dashboard', 'reports.view']);
  const c = mk('gone', ['reports.dashboard', 'reports.view']);
  const d = mk('lost', ['reports.dashboard', 'reports.view']);
  const e = mk('ref', ['reports.dashboard', 'reports.view']);
  const f = mk('rem', ['reports.dashboard', 'reports.view']);
  for (const u of [a, b, c, d, e, f]) call('webUsers.invite', { userId: u });
  db.prepare("UPDATE web_users SET state = 'active' WHERE user_id = ?").run(b);
  db.prepare("UPDATE web_users SET state = 'refused' WHERE user_id = ?").run(e);
  call('webUsers.remove', { userId: f });
  call('users.save', { id: c, username: 'gone', perms: ['reports.dashboard', 'reports.view'], active: false });
  call('users.save', { id: d, username: 'lost', perms: ['students.view'] });

  // the service's own helper: it knows who may open Reports
  const by = Object.fromEntries(service.webUsers.listForSync().map((r) => [r.username, r]));
  assert.equal(by.inv.state, 'invited');
  assert.match(by.inv.inviteHash, /^[0-9a-f]{64}$/);
  assert.equal(by.act.state, 'active');
  assert.equal(by.act.inviteHash, null); // only a pending invite is sent
  assert.equal(by.gone.state, 'removed');
  assert.equal(by.lost.state, 'removed');
  assert.equal(by.ref.state, 'invited');
  assert.equal(by.ref.inviteHash, null);
  assert.equal(by.rem.state, 'removed');
  assert.equal(by.inv.resetCount, 1);
  assert.equal(by.inv.displayName, 'inv');
});

test('expired invite gives inviteHash null', () => {
  const { db, call, mk } = setup();
  const uid = mk('boss', ['reports.dashboard', 'reports.view']);
  call('webUsers.invite', { userId: uid });
  const row = db.prepare('SELECT invite_expires_at FROM web_users WHERE user_id = ?').get(uid);
  const live = listForSync(db, row.invite_expires_at - 1, () => true);
  assert.match(live[0].inviteHash, /^[0-9a-f]{64}$/);
  const late = listForSync(db, row.invite_expires_at + 1, () => true);
  assert.equal(late[0].inviteHash, null);
  assert.equal(late[0].state, 'invited');
  assert.equal(late[0].inviteExpiresAt, null);
  assert.throws(() => listForSync(db, 0), /eligible/);
});

test('invite and link with a request id leave no secret in rpc_requests (invite keeps a marker only); a trailing slash in the address is dropped', () => {
  const { db, service, mk, policy } = setup();
  const token = service.call('auth.login', { username: 'admin', password: 'admin1' }).result.token;
  const uid = mk('boss', ['reports.dashboard', 'reports.view']);
  policy.get = () => ({ enabled: true, address: ADDRESS + '/' });
  const inv = service.call('webUsers.invite', { userId: uid }, { token, rid: 'r1' }).result;
  service.call('webUsers.link', { userId: uid }, { token, rid: 'r2' });
  assert.ok(!inv.link.includes('com//'));
  const secret = inv.link.split('#')[1];
  const dump = JSON.stringify(db.prepare('SELECT * FROM rpc_requests').all());
  assert.ok(!dump.includes(secret));
  assert.equal(db.prepare("SELECT COUNT(*) n FROM rpc_requests WHERE rid = 'r2'").get().n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM rpc_requests WHERE rid = 'r1'").get().n, 1, 'a marker, so a repeat is not a second invite');
});
