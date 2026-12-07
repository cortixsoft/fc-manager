// Web user tick in the user form: who may have web access and what the status line says. Pure (no React),
// so the tests can load it directly. Same rule as electron/web/users.js `eligible`: the server side decides for real.
const pad = (n) => String(n).padStart(2, '0');
export const fmtWebDate = (ms) => {
  const d = new Date(ms);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};

// user: a users.list row (active, is_admin, perms[]); policy: the web.status answer ({ enabled }).
export function canTickWeb(user, policy) {
  if (!user || !policy || !policy.enabled || user.active === false) return false;
  if (user.is_admin) return true;
  const perms = user.perms || [];
  return perms.includes('reports.view') || perms.includes('reports.dashboard');
}

// A row from webUsers.list counts as ticked until the access is removed.
export const webTicked = (row) => !!row && ['invited', 'active', 'refused'].includes(row.state);

export function webUserStatusText(row, now, t) {
  if (!row) return '';
  if (row.state === 'active') return t('web.stateActive', { date: fmtWebDate(row.acceptedAt || now) });
  if (row.state === 'refused') return t('web.stateRefused');
  if (row.state === 'invited') return row.inviteExpiresAt && row.inviteExpiresAt <= now ? t('web.stateExpired') : t('web.stateInvited');
  return '';
}

// The host's own answer (webUsers.list `eligible`) wins when the user is in the list; canTickWeb is the fallback.
export function mayTickWeb(row, user, policy) {
  if (!policy || !policy.enabled) return false;
  return row && typeof row.eligible === 'boolean' ? row.eligible : canTickWeb(user, policy);
}
