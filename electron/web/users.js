// Web users: which app users may open the club's reports on the web, and their invite links.
// The invite secret never leaves this PC except inside the link shown to the admin: it is stored encrypted
// (the `crypt` helper, safeStorage) and is never part of list() or of what is sent to the server.
const crypto = require('crypto');

const INVITE_MS = 7 * 24 * 60 * 60 * 1000;
const b64url = (n) => crypto.randomBytes(n).toString('base64url');
const sha256Hex = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');

// An invite is still usable only while it is pending and not past its date.
const validInvite = (row, now) => row && row.state === 'invited' && row.invite_id && row.invite_expires_at > now;

// What the server is told about each web user. A user who is inactive or has lost the reports rights is
// sent as removed, so their web access closes at the next sync.
function listForSync(db, now, eligible) {
  if (typeof eligible !== 'function') throw new Error('listForSync needs an eligible() check');
  const rows = db
    .prepare(
      `SELECT w.*, u.username, u.full_name, u.is_admin, u.rights, u.role_id, u.active, u.group_ids
         FROM web_users w JOIN users u ON u.id = w.user_id ORDER BY w.user_id`
    )
    .all();
  return rows.map((r) => {
    const live = r.state !== 'removed' && !!r.active && eligible(r);
    const state = !live ? 'removed' : r.state === 'active' ? 'active' : 'invited';
    const inviteHash = live && validInvite(r, now) ? sha256Hex(r.invite_id) : null;
    return {
      appUserId: r.user_id,
      username: r.username,
      displayName: r.full_name || r.username,
      state,
      inviteHash,
      inviteExpiresAt: inviteHash ? r.invite_expires_at : null,
      resetCount: r.reset_count,
    };
  });
}

// eligible(userRow) -> bool: active user who can open Reports (decided by the permission code in auth.js).
function createWebUsers({ db, crypt, policy, now = () => Date.now(), log, AppError, eligible }) {
  const one = (sql, ...a) => db.prepare(sql).get(...a);
  const run = (sql, ...a) => db.prepare(sql).run(...a);

  // The row change and its activity-log line stay together; inside the service's own transaction just run.
  function atomically(fn) {
    if (db.isTransaction) return fn();
    db.exec('BEGIN IMMEDIATE');
    try {
      const out = fn();
      db.exec('COMMIT');
      return out;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  const userRow = (id) => one('SELECT * FROM users WHERE id = ?', Number(id));
  const linkOf = (id, secret, address) => `${String(address).replace(/\/+$/, '')}/invite/${id}#${secret}`;

  function currentLink(row) {
    const { enabled, address } = policy.get();
    if (!enabled || !validInvite(row, now())) return { link: null };
    try {
      return { link: linkOf(row.invite_id, crypt.decrypt(row.invite_secret), address), expiresAt: row.invite_expires_at };
    } catch {
      return { link: null }; // the secret can't be read on this PC (restored backup): a new invite is needed
    }
  }

  const methods = {
    'webUsers.list': () =>
      db
        .prepare('SELECT u.*, w.state AS w_state, w.invite_expires_at, w.accepted_at, w.pub_ok_at FROM users u LEFT JOIN web_users w ON w.user_id = u.id ORDER BY u.is_admin DESC, u.full_name COLLATE NOCASE')
        .all()
        .map((u) => ({
          userId: u.id,
          username: u.username,
          fullName: u.full_name,
          state: u.w_state || null,
          inviteExpiresAt: u.invite_expires_at ?? null,
          acceptedAt: u.accepted_at ?? null,
          pubOkAt: u.pub_ok_at ?? null,
          eligible: !!u.active && eligible(u),
        })),

    'webUsers.invite': ({ userId } = {}, ctx = {}) => {
      const user = userRow(userId);
      if (!user) throw new AppError('NOT_FOUND');
      if (!policy.get().enabled) throw new AppError('WEB_OFF');
      if (!user.active || !eligible(user)) throw new AppError('WEB_NOT_ELIGIBLE');
      const { address } = policy.get();
      const id = b64url(16);
      const secret = b64url(32);
      const t = now();
      return atomically(() => {
        const before = one('SELECT state FROM web_users WHERE user_id = ?', user.id);
        const fresh = !before || before.state === 'removed';
        if (before) {
          run(
            `UPDATE web_users SET state = 'invited', invite_id = ?, invite_secret = ?, invite_expires_at = ?, accepted_at = NULL,
               pub = NULL, pub_ok_at = NULL, reset_count = reset_count + 1, synced_at = NULL, updated_at = ? WHERE user_id = ?`,
            id, crypt.encrypt(secret), t + INVITE_MS, t, user.id
          );
        } else {
          run(
            `INSERT INTO web_users (user_id, state, invite_id, invite_secret, invite_expires_at, reset_count, created_at, updated_at)
             VALUES (?, 'invited', ?, ?, ?, 1, ?, ?)`,
            user.id, id, crypt.encrypt(secret), t + INVITE_MS, t, t
          );
        }
        log(ctx, fresh ? 'web.invite' : 'web.reset', user.username);
        return { link: linkOf(id, secret, address), expiresAt: t + INVITE_MS };
      });
    },

    'webUsers.link': ({ userId } = {}) => currentLink(one('SELECT * FROM web_users WHERE user_id = ?', Number(userId))),

    'webUsers.remove': ({ userId } = {}, ctx = {}) => {
      const user = userRow(userId);
      const row = user && one('SELECT state FROM web_users WHERE user_id = ?', user.id);
      if (!row || row.state === 'removed') return { ok: true };
      atomically(() => {
        // The row stays (state removed) until the server confirms; the secret is no longer needed.
        run(`UPDATE web_users SET state = 'removed', invite_secret = NULL, invite_expires_at = NULL, synced_at = NULL, updated_at = ? WHERE user_id = ?`, now(), user.id);
        log(ctx, 'web.remove', user.username);
      });
      return { ok: true };
    },
  };

  return { methods, listForSync: () => listForSync(db, now(), eligible) };
}

module.exports = { createWebUsers, listForSync, INVITE_MS };
