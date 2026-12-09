// The Main PC's licence: loads the saved activation, activates a key (the pending one from the installer, or one
// pasted in Settings), checks with our server whenever it can, and answers state() for the service and the screens.
// Nothing here throws: a broken file or a dead network only means less information, never a stopped club.
const { readKey, readActivation } = require('./format');
const { evaluate } = require('./state');
const { dateOf } = require('../dates.mjs');

const dayNumber = (ymd) => {
  const [y, m, d] = String(ymd).slice(0, 10).split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86400000;
};

function createLicenceManager({ store, client, machineId, publicKeyPem, now = () => new Date() }) {
  const safe = (fn, fallback = null) => {
    try {
      return fn();
    } catch {
      return fallback;
    }
  };
  let error = null; // { code, detail } of the last activation attempt that went wrong
  let memo = null;
  let cache = null;
  let settled = false; // the first start() has tried the pending key (or gave up): the licence id is as good as it will get

  const loadMemo = () => {
    if (!memo) memo = safe(() => store.readMemo(), null) || { lastSeen: null, lastOnline: null, revoked: false };
    return memo;
  };
  const setMemo = (patch) => {
    memo = { ...loadMemo(), ...patch };
    safe(() => store.saveMemo(memo));
    cache = null;
  };
  const today = () => dateOf(now());
  const activationText = () => safe(() => store.readActivation());
  const payloadOf = (text) => {
    const r = text ? readActivation(text, publicKeyPem) : null;
    return r && r.ok && r.payload.machineId ? r.payload : null;
  };
  // A save that really happened: false when the file could not be written (antivirus holding it, disk full).
  const saved = (fn) => {
    try {
      fn();
      return true;
    } catch {
      return false;
    }
  };
  // A good answer from our server: online now. Its time (only ever read together with a verified activation for this
  // PC, over HTTPS) also repairs the latest-date-seen, so one start with a wrong clock does not lock the club until then.
  const markOnline = (serverTime) => {
    const patch = { lastOnline: now().toISOString(), revoked: false };
    if (typeof serverTime === 'string' && !Number.isNaN(Date.parse(serverTime))) patch.lastSeen = dateOf(new Date(serverTime));
    setMemo(patch);
  };

  function state() {
    const day = today();
    if (cache && cache.day === day) return cache.state;
    const m = loadMemo();
    const activation = payloadOf(activationText());
    let s = evaluate({ activation, machineId, now: day, lastSeen: m.lastSeen, lastOnline: m.lastOnline });
    const pendingText = safe(() => store.readPending());
    if (!activation && pendingText) {
      const k = readKey(pendingText, publicKeyPem);
      if (k.ok) s = { ...s, status: 'unactivated', club: k.payload.club ?? null, type: k.payload.type ?? null, validUntil: k.payload.validUntil ?? null };
    }
    if (activation && m.revoked && s.status !== 'unactivated') s = { ...s, status: 'readonly', warnings: [...s.warnings, 'REVOKED'] };
    s = { ...s, pending: !!pendingText, error };
    cache = { day, state: s };
    return s;
  }

  // The latest date seen only moves forward, so a clock set back can be recognised.
  function tick() {
    const day = today();
    const m = loadMemo();
    if (!m.lastSeen || day > m.lastSeen) setMemo({ lastSeen: day });
    return state();
  }

  // Activates a key text with the server and saves the result. Returns the client's answer shape.
  async function activate(keyText) {
    let r;
    try {
      r = await client.activate(keyText);
    } catch {
      r = { ok: false, error: 'OFFLINE' };
    }
    if (!r.ok) return r;
    const p = payloadOf(r.activation);
    if (!p) return { ok: false, error: 'BAD_SIGNATURE' };
    if (p.machineId !== machineId) return { ok: false, error: 'WRONG_MACHINE' };
    // The pending key (the installer's copy) goes only after the activation is safely on disk.
    if (!saved(() => store.saveActivation(r.activation))) return { ok: false, error: 'SAVE_FAILED' };
    safe(() => store.clearPending());
    error = null;
    markOnline(r.serverTime);
    return { ok: true };
  }

  async function activatePending() {
    const text = safe(() => store.readPending());
    if (!text) return;
    const k = readKey(text, publicKeyPem);
    if (!k.ok) {
      safe(() => store.clearPending());
      error = { code: k.error };
      cache = null;
      return;
    }
    const r = await activate(text);
    if (r.ok) return;
    if (r.error === 'OFFLINE') return; // try again at the next check
    error = { code: r.error, ...(r.detail ? { detail: r.detail } : {}) };
    if (r.error !== 'ALREADY_ACTIVATED' && r.error !== 'SAVE_FAILED') safe(() => store.clearPending());
    cache = null;
  }

  async function refresh() {
    try {
      await activatePending();
      const text = activationText();
      // Only this PC's own activation is ever sent to the server (a reinstalled PC shows "not activated", never "cancelled").
      if (text && payloadOf(text)?.machineId === machineId) {
        let r;
        try {
          r = await client.check(text);
        } catch {
          r = { ok: false, error: 'OFFLINE' };
        }
        if (r.ok && payloadOf(r.activation)?.machineId === machineId) {
          if (r.activation !== text) safe(() => store.saveActivation(r.activation));
          markOnline(r.serverTime);
        } else if (!r.ok && r.error === 'REVOKED') {
          setMemo({ lastOnline: now().toISOString(), revoked: true });
        }
      }
    } catch {
      /* never stops the club */
    }
    cache = null;
    return tick();
  }

  async function start() {
    tick();
    try {
      return await refresh();
    } finally {
      settled = true;
    }
  }

  async function importKey(text) {
    const k = readKey(text, publicKeyPem);
    if (!k.ok) return { ok: false, error: k.error };
    const r = await activate(String(text));
    if (r.ok) return { ok: true, state: tick() };
    if (r.error === 'OFFLINE') {
      if (!saved(() => store.savePending(String(text)))) return { ok: false, error: 'SAVE_FAILED' };
      cache = null;
      return { ok: false, error: 'OFFLINE', pending: true };
    }
    return r.detail ? { ok: false, error: r.error, detail: r.detail } : { ok: false, error: r.error };
  }

  // The offline fallback: an activation file the owner issued by hand for this PC's machine code.
  async function importActivationFile(text) {
    const r = readActivation(text, publicKeyPem);
    if (!r.ok) return { ok: false, error: r.error };
    if (r.payload.machineId !== machineId) return { ok: false, error: 'WRONG_MACHINE' };
    if (!saved(() => store.saveActivation(String(text).replace(/[\s​-‍﻿]/g, '')))) return { ok: false, error: 'SAVE_FAILED' };
    safe(() => store.clearPending());
    error = null;
    // Only a file made in the last day or so counts as proof of being online: an old file imported again must not
    // restart the offline timer (and no file clears a "cancelled" mark; the next online check does).
    const issued = r.payload.activatedAt;
    if (issued && dayNumber(issued) >= dayNumber(today()) - 1) {
      setMemo({ lastOnline: now().toISOString() });
    } else if (issued && !Number.isNaN(Date.parse(issued)) && (!loadMemo().lastOnline || Date.parse(issued) > Date.parse(loadMemo().lastOnline))) {
      setMemo({ lastOnline: new Date(Date.parse(issued)).toISOString() });
    }
    return { ok: true, state: tick() };
  }

  return { start, refresh, tick, state, settled: () => settled, importKey, importActivationFile, machineCode: () => machineId };
}

module.exports = { createLicenceManager };
