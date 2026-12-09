// What this club may use, decided from facts only (no clock, no files, no network): easy to test.
// status: licensed | warning (works, shows a notice) | readonly | unactivated (licence of another PC) | none.
const config = require('./config');

const dayNumber = (ymd) => {
  const [y, m, d] = String(ymd).slice(0, 10).split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86400000;
};

// activation: the verified activation payload or null; now / lastSeen: 'YYYY-MM-DD'; lastOnline: ISO or null.
function evaluate({ activation, machineId, now, lastSeen = null, lastOnline = null }) {
  const base = { features: [], maxPcs: null, maxStudents: null, validUntil: null, club: null, type: null, licenceId: null, warnings: [] };
  if (!activation) return { ...base, status: 'none' };
  const lic = activation.licence;
  const s = {
    ...base,
    club: lic.club ?? null,
    type: lic.type,
    validUntil: lic.validUntil ?? null,
    maxPcs: lic.maxPcs ?? null,
    maxStudents: lic.maxStudents ?? null,
    features: lic.features === '*' ? '*' : (Array.isArray(lic.features) ? lic.features.filter((f) => typeof f === 'string') : []),
  };
  if (activation.machineId !== machineId) return { ...s, status: 'unactivated', features: [] };
  s.licenceId = typeof lic.id === 'string' ? lic.id : null; // only this PC's own licence: the server joins the club by it

  const today = dayNumber(now);
  const warnings = [];
  let readonly = false;
  let warn = false;

  // The latest date seen, and the server-signed activation date as a floor (a day of slack: time zones, a slow clock).
  if ((lastSeen && today < dayNumber(lastSeen)) || (activation.activatedAt && today < dayNumber(activation.activatedAt) - 1)) {
    readonly = true;
    warnings.push('CLOCK_BACK');
  }
  if (s.validUntil) {
    const left = dayNumber(s.validUntil) - today;
    if (left < 0) {
      readonly = true;
      warnings.push('EXPIRED');
    } else if (left <= config.WARN_DAYS) {
      warn = true;
      warnings.push('ENDS_SOON');
    }
  }
  const online = dayNumber(lastOnline || activation.activatedAt);
  const away = today - online;
  if (away > config.OFFLINE_DAYS) {
    readonly = true;
    warnings.push('OFFLINE_TOO_LONG');
  } else if (away >= config.OFFLINE_DAYS - config.WARN_DAYS) {
    warn = true;
    warnings.push('OFFLINE_SOON');
  }
  return { ...s, status: readonly ? 'readonly' : warn ? 'warning' : 'licensed', warnings };
}

// A licensed feature is locked when enforcement is on and the licence does not cover it.
function isLocked(state, featureId, { enforce = config.ENFORCE } = {}) {
  if (!enforce) return false;
  if (state.status !== 'licensed' && state.status !== 'warning') return true;
  return state.features !== '*' && !state.features.includes(featureId);
}

module.exports = { evaluate, isLocked };
