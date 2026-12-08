// Answers the 8 report calls from a per-user extract, read-only, with the user's permissions and the extract's
// frozen clock. Pure ES module: runs in the browser (SQLite WebAssembly) and in tests (node:sqlite).
//   adapter: { all(sql, params?), one(sql, params?), fn(name, (...args) => any) }  (fn registers an SQL function)

import { readMeta } from './extractMeta.mjs';
import { createReportQueries, REPORT_METHODS, ReportError } from './reportQueries.mjs';
import { allowed, filterResult, has, outOfScope } from './reportAccess.mjs';

// Named parameters the SQL does not use are dropped (node:sqlite rejects extras); missing ones become null.
export function bindParams(sql, params = {}) {
  const out = {};
  for (const m of sql.matchAll(/[:$@]([A-Za-z_]\w*)/g)) {
    let v = params[m[1]];
    if (v === undefined) v = null;
    if (typeof v === 'boolean') v = v ? 1 : 0;
    out[m[1]] = v;
  }
  return out;
}

// '2026-12-31T23:59:00' -> a local wall-clock Date, whatever the host's time zone or clock.
export function clockOf(madeAt) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(madeAt || '');
  if (!m) throw new Error('BAD_MADE_AT');
  const [y, mo, d, hh, mm] = m.slice(1).map(Number);
  return new Date(y, mo - 1, d, hh, mm);
}

export function createExtractRpc(adapter) {
  const meta = readMeta(adapter);
  const { account } = meta;
  const groups = account.groups ? new Set(account.groups) : null;
  adapter.fn('in_scope', (g) => (groups === null || (g != null && groups.has(Number(g))) ? 1 : 0));
  adapter.fn('scope_all', () => (groups === null ? 1 : 0));
  adapter.fn('ulower', (s) => (s == null ? null : String(s).toLowerCase()));

  const queries = createReportQueries(adapter);
  const fixed = clockOf(meta.madeAt);
  const env = {
    clock: () => new Date(fixed.getTime()),
    settings: () => Object.fromEntries(adapter.all('SELECT key, value FROM settings').map((r) => [r.key, r.value])),
    may: (perm) => has(account, perm),
    user: meta.user.fullName || meta.user.username, // as the app names the signed-in user (ctx.user = paid_by)
  };

  function call(method, params) {
    try {
      if (!REPORT_METHODS.includes(method)) return { ok: false, error: 'READ_ONLY' };
      if (!allowed(method, params, account)) return { ok: false, error: 'FORBIDDEN' };
      if (outOfScope(method, account)) return { ok: false, error: 'OUT_OF_SCOPE' };
      const data = filterResult(method, queries[method](params || {}, env), account);
      return { ok: true, data };
    } catch (err) {
      return { ok: false, error: err instanceof ReportError ? err.message : 'INTERNAL' };
    }
  }

  return { meta, call };
}
