// Date and text helpers shared by the app and the browser reports. Pure: imports nothing.

export const pad = (n) => String(n).padStart(2, '0');
export const dateOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addMonths = (period, n) => {
  const [y, m] = period.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};
export const addDays = (iso, n) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const blank = (v) => v == null || String(v).trim() === '';
export const str = (v) => (blank(v) ? null : String(v).trim());
// The months from `from` to `to` (dates or months), at most 36; none when the range is wrong.
export const monthsBetween = (from, to) => {
  const a = String(from || '').slice(0, 7);
  const b = String(to || '').slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(a) || !/^\d{4}-\d{2}$/.test(b) || a > b) return [];
  const out = [];
  for (let m = a; m <= b && out.length < 36; m = addMonths(m, 1)) out.push(m);
  return out;
};
