// Test-only licence signing: a fresh P-256 key pair per process, and helpers that make key / activation texts
// exactly as the server (Plan 2) will. The real private key never exists in this repository.
const crypto = require('crypto');

const b64u = (buf) => Buffer.from(buf).toString('base64url');
const pair = () => crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });

function createSigner(keys = pair()) {
  const publicKeyPem = keys.publicKey.export({ type: 'spki', format: 'pem' });
  const sign = (text) => b64u(crypto.sign('sha256', Buffer.from(text), { key: keys.privateKey, dsaEncoding: 'ieee-p1363' }));
  const make = (prefix, payload) => {
    const head = `${prefix}.${b64u(JSON.stringify(payload))}`;
    return `${head}.${sign(head)}`;
  };
  return {
    publicKeyPem,
    privateKeyPem: keys.privateKey.export({ type: 'pkcs8', format: 'pem' }),
    makeKey: (payload) => make('FCL1', payload),
    makeActivation: (payload) => make('FCA1', payload),
  };
}

const defaultSigner = createSigner();

// A lifetime, unlimited, all-features licence payload (Pyunik's shape); overrides replace fields.
const keyPayload = (over = {}) => ({
  v: 1, id: 'lic-1', clubId: 'club-1', club: 'Pyunik', type: 'lifetime', validUntil: null,
  maxPcs: null, maxStudents: null, features: '*', issuedAt: '2026-12-09', ...over,
});
const activationPayload = (over = {}, licence = keyPayload()) => ({
  v: 1, licence, machineId: 'a'.repeat(64), activatedAt: '2026-12-09', ...over,
});

module.exports = { createSigner, defaultSigner, keyPayload, activationPayload, b64u };
