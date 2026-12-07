// Permission rules and result filtering for the 8 report calls. Shared by the app (electron/auth.js) and the
// browser, so both apply exactly the same rules. Browser-safe: imports only other shared .mjs files.
import { REPORT_METHODS } from './reportQueries.mjs';

// Student data only people with «students.personal» see (and keep when they save a student without it).
export const PERSONAL_FIELDS = ['phone', 'email', 'address', 'document_no', 'parent_phone', 'parent_doc_no', 'parent_doc_issuer', 'parent_doc_date',
  'parent_ssn', 'parent_address', 'parent_email', 'parent_messenger'];

export const anyStudentMenu = ['students.view', 'payments.view', 'attendance.view', 'contracts.view'];

// A rule is a tick, or a function (params) giving a list of needs; a need is a tick, or a list of ticks any one
// of which will do. [] = anyone signed in.
export const REPORT_RULES = {
  'dashboard.summary': 'reports.dashboard',
  'dashboard.today.list': (p) => (p.mine === false ? ['reports.dashboard', 'reports.salesAll'] : ['reports.dashboard']),
  'groups.list': () => [],
  'students.list': () => [anyStudentMenu],
  'reports.list': 'reports.view',
  'stats.sheet': 'reports.view',
  'individual.sheet': () => ['reports.view', 'individual.view'],
  'reports.sheet': (p) => [p.kind === 'salesAnalysis' ? 'reports.sales' : 'reports.view'],
};

export const has = (account, perm) => !!account && (account.is_admin || account.perms.includes(perm));

export function allowed(method, params, account) {
  if (!REPORT_METHODS.includes(method)) return false;
  if (account && account.is_admin) return true;
  const rule = REPORT_RULES[method];
  const needs = typeof rule === 'function' ? rule(params || {}, account) : [rule];
  return needs.every((n) => (Array.isArray(n) ? n.length === 0 || n.some((p) => has(account, p)) : has(account, n)));
}

export function hidePersonal(s, account) {
  if (has(account, 'students.personal') || !s) return s;
  const r = { ...s };
  for (const f of PERSONAL_FIELDS) if (f in r) r[f] = null;
  return r;
}

export function hideMoney(s, account) {
  if (has(account, 'payments.view') || !s) return s;
  return { ...s, monthly_fee: null, first_fee: null, ...('months' in s ? { months: [], overdue: 0, unpaid: 0 } : {}) };
}

// «Անհատական»: the packages' amounts only for those who see payments.
export const hideRowMoney = (r) => ({ ...r, monthly_fee: null, overdue: 0, package: r.package ? { ...r.package, amount: null, status: null } : null });

// «Անհատական» sheet: amounts only with «payments.view», the parent's phone only with «students.personal».
function hideIndividual(result, account) {
  const pay = has(account, 'payments.view');
  const personal = has(account, 'students.personal');
  const phoneShown = (r) => r.parent_phone != null;
  if (pay && (personal || !result.months.some((m) => m.rows.some(phoneShown)))) return result;
  const row = (r) => {
    const x = pay ? r : hideRowMoney(r);
    return !personal && 'parent_phone' in x ? { ...x, parent_phone: null } : x;
  };
  return { months: result.months.map((m) => ({ ...m, rows: m.rows.map(row) })) };
}

// Calls a user limited to some groups may not make: they show the whole club (the app answers OUT_OF_SCOPE).
export const WHOLE_CLUB_METHODS = ['individual.sheet', 'stats.sheet'];
export const outOfScope = (method, account) =>
  !!account && !account.is_admin && Array.isArray(account.groups) && WHOLE_CLUB_METHODS.includes(method);

export function filterResult(method, result, account) {
  if (!account || account.is_admin || !result) return result;
  if (method === 'students.list') return result.map((s) => hideMoney(hidePersonal(s, account), account));
  if (method === 'individual.sheet') return hideIndividual(result, account);
  // Activity meta holds old / new values of changed fields (phone, ՀԾՀ, fee...): personal data.
  if (method === 'dashboard.summary' && !has(account, 'students.personal') && Array.isArray(result.activity))
    return { ...result, activity: result.activity.map((a) => ({ ...a, meta: null })) };
  if ((method === 'reports.list' || method === 'reports.sheet') && !has(account, 'students.personal') && Array.isArray(result)) {
    return result.map((r) => {
      const x = { ...r };
      for (const f of [...PERSONAL_FIELDS, 'parent_phone']) if (f in x) x[f] = null;
      return x;
    });
  }
  return result;
}
