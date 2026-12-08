// The invite link is /invite/<id>#<secret>. The secret never goes to the server (a hash is not sent), and it is
// removed from the address bar right away so it does not stay in history or on screen. Pure: location and history
// are passed in so tests can drive it.
export function takeInviteFromLocation(location, history) {
  const m = /^\/invite\/([^/]+)\/?$/.exec(location.pathname || '');
  if (!m) return null;
  const secret = String(location.hash || '').replace(/^#/, '');
  if (secret) history.replaceState(null, '', location.pathname);
  return { inviteId: decodeURIComponent(m[1]), secret };
}
