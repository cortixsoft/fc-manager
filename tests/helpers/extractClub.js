// Shared by the extract tests (BL-29): the roles matrix and one seeded club with an extract built per role.
const path = require('path');
const { makeService, ok } = require('../helpers');
const { openAdapter } = require('./extractAdapter');
const { richSeed, NOW, CASHIER_A } = require('./richSeed');
const { buildExtract } = require('../../electron/webExtract');

const ROLES = [
  { key: 'accountant', username: 'acc', full_name: 'Accountant', perms: ['reports.view', 'reports.dashboard', 'payments.view'] },
  { key: 'noPayments', username: 'nopay', full_name: 'No Pay', perms: ['reports.view', 'reports.dashboard', 'students.view', 'students.personal', 'individual.view'] },
  { key: 'noPersonal', username: 'nopers', full_name: 'No Personal', perms: ['reports.view', 'reports.dashboard', 'reports.salesAll', 'payments.view', 'students.view', 'individual.view'] },
  // Cashier A: sales of their own today, others' not (no «reports.salesAll», no «reports.view»).
  { key: 'salesNoAll', username: 'kassa1', full_name: CASHIER_A, perms: ['reports.dashboard', 'reports.sales', 'payments.view', 'payments.take', 'students.view'] },
  { key: 'limited', username: 'coach', full_name: 'Coach One', perms: ['reports.view', 'reports.dashboard', 'payments.view', 'students.view', 'students.personal', 'individual.view'], groups: [1, 2] },
  // Only the dashboard (students.personal can't stand alone: it needs students.view, auth.js requiresOf).
  { key: 'dashOnly', username: 'dash', full_name: 'Dash Only', perms: ['reports.dashboard'] },
];

// A user with no tick at all: groups.list is the only call open to them.
const GROUPS_ONLY = { key: 'groupsOnly', username: 'plain', full_name: 'Plain User', perms: [] };

// One seeded club, a snapshot of it (as the copies cycle makes), and an extract per role.
async function buildClub(extraRoles = []) {
  const all = [...ROLES, ...extraRoles];
  const { service, db, dir } = makeService({}, () => new Date(NOW));
  const { tokens } = richSeed(service, db, { users: all });
  const snapshotPath = path.join(dir, 'snapshot.db');
  db.exec(`VACUUM INTO '${snapshotPath.replace(/'/g, "''")}'`);
  const accounts = ok(service.call('users.list', {}, { token: tokens.admin }));
  const { createExtractRpc } = await import('../../electron/extractRpc.mjs');
  const roles = {};
  for (const key of ['admin', ...all.map((r) => r.key)]) {
    const username = key === 'admin' ? 'admin' : all.find((r) => r.key === key).username;
    const user = accounts.find((u) => u.username === username);
    const outPath = path.join(dir, 'extracts', `${key}.db`);
    const built = await buildExtract({ snapshotPath, user, clubName: 'Test FC', now: new Date(NOW), outPath });
    const adapter = await openAdapter(outPath, { readOnly: true });
    roles[key] = { token: tokens[key], user, built, adapter, rpc: createExtractRpc(adapter) };
  }
  return { service, db, dir, roles, snapshotPath };
}

module.exports = { ROLES, GROUPS_ONLY, buildClub };
