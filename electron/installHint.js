// What the installer tells the first-run screen (installer/fcm-installer.ps1 -Action WriteHandoff): which kind of PC this
// is and, for a Secondary PC, where the Main PC was found. Read once, only while this PC has no mode yet, and removed
// when setup succeeds. It is a convenience: any wrong or odd file is ignored (null) and setup works as before.
const fs = require('fs');
const path = require('path');

const FILE = 'install-hint.json';
const ADDRESS = /^[A-Za-z0-9._-]{1,253}$/;

function readHint(dir) {
  let raw;
  try {
    raw = fs.readFileSync(path.join(dir, FILE), 'utf8').replace(/^﻿/, '');
  } catch {
    return null;
  }
  let h;
  try {
    h = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!h || typeof h !== 'object' || h.v !== 1) return null;
  if (h.role !== 'main' && h.role !== 'secondary') return null;
  if (!Number.isInteger(h.hostPort) || h.hostPort < 1 || h.hostPort > 65535) return null;
  if (typeof h.hostAddress !== 'string') return null;
  if (h.role === 'secondary' && !ADDRESS.test(h.hostAddress)) return null;
  if (h.role === 'main' && h.hostAddress !== '') return null;
  return { role: h.role, hostAddress: h.hostAddress, hostPort: h.hostPort };
}

function clearHint(dir) {
  try {
    fs.rmSync(path.join(dir, FILE), { force: true });
  } catch {
    /* a leftover hint is harmless: it is only read while this PC has no mode */
  }
}

module.exports = { readHint, clearHint };
