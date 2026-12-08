// Holidays → the share of the monthly fee each month costs. The fee works in half-months
// (I: days 1–15, II: 16 – end of month); a half that is at least half covered by a holiday is free.
// Example: 15.12 – 15.01 → December 50% (its 2nd half), January 50% (its 1st half).
// Pure (no Node imports) so the browser reports can use it; electron/holidays.js re-exports it.
// The same logic is in src/holidays.js for the screens.

import { pad } from './dates.mjs';

const daysIn = (y, m) => new Date(y, m, 0).getDate();
const toDay = (iso) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86400000;

// "YYYY-MM" → Set of the halves (1, 2) the date ranges cover.
export function freeHalves(holidays) {
  const halves = new Map();
  for (const h of Array.isArray(holidays) ? holidays : []) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(h?.from || '') || !/^\d{4}-\d{2}-\d{2}$/.test(h?.to || '') || h.to < h.from) continue;
    const a = toDay(h.from);
    const b = toDay(h.to);
    let y = Number(h.from.slice(0, 4));
    let m = Number(h.from.slice(5, 7));
    for (let i = 0; i < 36; i++) {
      const period = `${y}-${pad(m)}`;
      if (period > h.to.slice(0, 7)) break;
      const last = daysIn(y, m);
      for (const [half, d1, d2] of [[1, 1, 15], [2, 16, last]]) {
        const s = toDay(`${period}-${pad(d1)}`);
        const e = toDay(`${period}-${pad(d2)}`);
        const overlap = Math.min(b, e) - Math.max(a, s) + 1;
        if (overlap * 2 >= e - s + 1) {
          if (!halves.has(period)) halves.set(period, new Set());
          halves.get(period).add(half);
        }
      }
      m++;
      if (m > 12) {
        m = 1;
        y++;
      }
    }
  }
  return halves;
}

export function feeShares(holidays) {
  return Object.fromEntries([...freeHalves(holidays)].map(([p, set]) => [p, 100 - 50 * set.size]));
}

export const parseHolidays = (raw) => {
  try {
    const v = JSON.parse(raw || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

// What a student pays for a month, from the holidays setting. `settings` is a function returning the settings
// object, read at each call so a change is seen at once.
export function makeFees(settings) {
  const shares = () => feeShares(parseHolidays(settings().holidays));
  const feeFor = (fee, period, sh = shares()) => (sh[period] != null ? Math.round((Number(fee) * sh[period]) / 100) : Number(fee));
  // A student who joins on the 16th or later owes only the 2nd half of that month (with the holidays: their halves too).
  const joinsLate = (joinDate) => /^\d{4}-\d{2}-\d{2}/.test(joinDate || '') && Number(String(joinDate).slice(8, 10)) >= 16;
  const studentFee = (fee, period, joinDate) => {
    if (!(joinsLate(joinDate) && String(joinDate).slice(0, 7) === period)) return feeFor(fee, period);
    const free = new Set([1, ...(freeHalves(parseHolidays(settings().holidays)).get(period) || [])]);
    return Math.round((Number(fee) * (100 - 50 * free.size)) / 100);
  };
  return { feeShares: shares, feeFor, joinsLate, studentFee };
}
