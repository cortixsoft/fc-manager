// The licence files of this PC, kept in userData (outside data/, so never in a backup or an encrypted copy).
// The activation and the memo are written power-safely with a backup (electron/safeFile.js); the pending key is a
// plain text file because the installer writes it (Plan 3) and the app moves it into the activation flow at start.
const fs = require('fs');
const path = require('path');
const { readJsonSafe, writeJsonSafe } = require('./../safeFile');

function createLicenceStore({ dir }) {
  const activationFile = path.join(dir, 'licence.activation.json');
  const pendingFile = path.join(dir, 'licence.pending');
  const memoFile = path.join(dir, 'licence.memo.json');

  const readActivation = () => {
    const t = readJsonSafe(activationFile).data?.text;
    return typeof t === 'string' && t ? t : null;
  };
  const saveActivation = (text) => writeJsonSafe(activationFile, { text: String(text) });

  const readPending = () => {
    try {
      return fs.readFileSync(pendingFile, 'utf8').replace(/^﻿/, '').trim() || null;
    } catch {
      return null;
    }
  };
  const savePending = (text) => {
    fs.mkdirSync(dir, { recursive: true });
    const tmp = pendingFile + '.tmp';
    const fd = fs.openSync(tmp, 'w');
    try {
      fs.writeSync(fd, String(text));
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmp, pendingFile);
  };
  const clearPending = () => {
    fs.rmSync(pendingFile, { force: true });
    fs.rmSync(pendingFile + '.tmp', { force: true });
  };

  // lastSeen: the latest calendar date this PC has seen (a clock set back is caught against it);
  // lastOnline: when the last successful check with our server happened.
  const readMemo = () => {
    const d = readJsonSafe(memoFile).data || {};
    return {
      lastSeen: typeof d.lastSeen === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.lastSeen) ? d.lastSeen : null,
      lastOnline: typeof d.lastOnline === 'string' && !Number.isNaN(Date.parse(d.lastOnline)) ? d.lastOnline : null,
      revoked: d.revoked === true, // our server said this licence is cancelled; cleared by the next good check
    };
  };
  const saveMemo = ({ lastSeen = null, lastOnline = null, revoked = false } = {}) => writeJsonSafe(memoFile, { lastSeen, lastOnline, revoked });

  // The client PCs the Main PC has admitted (electron/licence/pcs.js).
  const pcsFile = path.join(dir, 'licence.pcs.json');
  const readPcs = () => readJsonSafe(pcsFile).data;
  const savePcs = (data) => writeJsonSafe(pcsFile, data, 0);

  return { readActivation, saveActivation, readPending, savePending, clearPending, readMemo, saveMemo, readPcs, savePcs };
}

module.exports = { createLicenceStore };
