// Licence texts: «FCL1.<payload>.<signature>» (the key the owner makes in the panel) and «FCA1.<payload>.<signature>»
// (the activation file bound to one PC). payload = base64url(JSON), signature = ECDSA P-256 / SHA-256, raw r||s,
// over the exact text before the last dot. The app only carries the public key: it can check, never make.
const crypto = require('crypto');

const KEY = 'FCL1';
const ACTIVATION = 'FCA1';

// Keys travel by email in wrapped blocks: all whitespace and zero-width characters are noise.
const clean = (text) => (typeof text === 'string' ? text.replace(/[\s​-‍﻿]/g, '') : '');

function parse(prefix, text, check) {
  const parts = clean(text).split('.');
  if (parts.length !== 3 || parts[0] !== prefix || !parts[1] || !parts[2]) return { ok: false, error: 'BAD_FORMAT' };
  let payload;
  try {
    payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    return { ok: false, error: 'BAD_FORMAT' };
  }
  if (!payload || typeof payload !== 'object' || payload.v !== 1 || !check(payload)) return { ok: false, error: 'BAD_FORMAT' };
  return { ok: true, payload, signed: `${parts[0]}.${parts[1]}`, signature: parts[2] };
}

const isKeyPayload = (p) => typeof p.id === 'string' && typeof p.clubId === 'string' && typeof p.type === 'string';
const isActivationPayload = (p) => typeof p.machineId === 'string' && !!p.licence && typeof p.licence === 'object' && isKeyPayload(p.licence);

const parseKey = (text) => parse(KEY, text, isKeyPayload);
const parseActivation = (text) => parse(ACTIVATION, text, isActivationPayload);

function verifySigned(signed, signature, publicKeyPem) {
  try {
    return crypto.verify('sha256', Buffer.from(signed), { key: publicKeyPem, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url'));
  } catch {
    return false;
  }
}

// True when the text's signature is good for this public key (any prefix).
function verifyText(text, publicKeyPem) {
  const t = clean(text);
  const dot = t.lastIndexOf('.');
  return dot > 0 && verifySigned(t.slice(0, dot), t.slice(dot + 1), publicKeyPem);
}

function read(parsed, publicKeyPem) {
  if (!parsed.ok) return parsed;
  if (!verifySigned(parsed.signed, parsed.signature, publicKeyPem)) return { ok: false, error: 'BAD_SIGNATURE' };
  return { ok: true, payload: parsed.payload };
}

const readKey = (text, publicKeyPem) => read(parseKey(text), publicKeyPem);
const readActivation = (text, publicKeyPem) => read(parseActivation(text), publicKeyPem);

module.exports = { parseKey, parseActivation, verifyText, readKey, readActivation };
