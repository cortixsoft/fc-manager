// Session / API error code -> the web.page.* text key. Pure, so the screens stay small.
export const ERROR_KEYS = {
  LOGIN_FAILED: 'web.page.errLogin',
  LOCKED: 'web.page.errLocked',
  RATE_LIMIT: 'web.page.errLocked',
  INVITE_INVALID: 'web.page.errInvite',
  EXTRACT_BAD: 'web.page.errExtract',
  EXTRACT_OLD_API: 'web.page.errOldApi',
  PAGE_OUTDATED: 'web.page.errPageOutdated',
  SESSION: 'web.page.errSessionEnded',
  NETWORK: 'web.page.errNetwork',
  CODE_EXPIRED: 'web.page.errCodeExpired',
  PASSWORD_SHORT: 'web.page.passwordShort',
  PASSWORD: 'web.page.oldWrong',
};
export const errorKey = (err) => ERROR_KEYS[err && err.code] || 'web.page.errUnexpected';

// «dd.mm.yyyy, hh:mm» from the extract's made-at (the club's own wall clock, kept as written).
export function fmtMadeAt(madeAt) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(String(madeAt || ''));
  return m ? `${m[3]}.${m[2]}.${m[1]}, ${m[4]}:${m[5]}` : '';
}
