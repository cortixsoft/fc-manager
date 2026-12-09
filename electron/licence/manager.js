// The Main PC's licence: loads the saved activation, activates a key (the pending one from the installer, or one
// pasted in Settings), checks with our server whenever it can, and answers state() for the service and the screens.
// Nothing here throws: a broken file or a dead network only means less information, never a stopped club.
const { readKey, readActivation } = require('./format');
const { evaluate } = require('./state');
const { dateOf } = require('../dates.mjs');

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
  const markOnline = () => setMemo({ lastOnline: now().toISOString(), revoked: false });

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
    if (activation && m.revoked) s = { ...s, status: 'readonly', warnings: [...s.warnings, 'REVOKED'] };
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
    safe(() => store.saveActivation(r.activation));
    safe(() => store.clearPending());
    error = null;
    markOnline();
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
    if (r.error !== 'ALREADY_ACTIVATED') safe(() => store.clearPending());
    cache = null;
  }

  async function refresh() {
    try {
      await activatePending();
      const text = activationText();
      if (text && payloadOf(text)) {
        let r;
        try {
          r = await client.check(text);
        } catch {
          r = { ok: false, error: 'OFFLINE' };
        }
        if (r.ok && payloadOf(r.activation)?.machineId === machineId) {
          if (r.activation !== text) safe(() => store.saveActivation(r.activation));
          markOnline();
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
    return refresh();
  }

  async function importKey(text) {
    const k = readKey(text, publicKeyPem);
    if (!k.ok) return { ok: false, error: k.error };
    const r = await activate(String(text));
    if (r.ok) return { ok: true, state: tick() };
    if (r.error === 'OFFLINE') {
      safe(() => store.savePending(String(text)));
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
    safe(() => store.saveActivation(String(text).replace(/[\s​-‍﻿]/g, '')));
    safe(() => store.clearPending());
    error = null;
    markOnline();
    return { ok: true, state: tick() };
  }

  return { start, refresh, tick, state, importKey, importActivationFile, machineCode: () => machineId };
}

module.exports = { createLicenceManager };
