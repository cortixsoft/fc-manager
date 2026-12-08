// Browser-side crypto for the web reports page. Only WebCrypto, TextEncoder, DecompressionStream and Uint8Array
// (no node: imports, no Buffer) so it runs in the tab and in Node tests. Formats: copy format v1
// (fcmanager-server docs/copies-format.md) and the app's electron/copies/format.js. Never logs key material.
const enc = new TextEncoder();

// Looked up on use, not at import: a page without WebCrypto (plain http, old browser) gets a coded error to show.
function sub() {
  const s = globalThis.crypto && globalThis.crypto.subtle;
  if (!s) throw Object.assign(new Error('NO_WEBCRYPTO'), { code: 'NO_WEBCRYPTO' });
  return s;
}

const HEADER_LEN = 100;
const MIN_CHUNK = 1024;
const MAX_CHUNK = 16 * 1024 * 1024;
const WRAP_LEN = 101;
const EMPTY = new Uint8Array(0);

const fail = (code) => Object.assign(new Error(code), { code });

function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}
const sha256 = async (b) => new Uint8Array(await sub().digest('SHA-256', b));
const hex8 = async (b) => [...(await sha256(b)).subarray(0, 8)].map((x) => x.toString(16).padStart(2, '0')).join('');
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]); // not secret-dependent enough to matter here
const view = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);

// ---- base64url, strict, no padding ----
const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const b64u = {
  encode(bytes) {
    let out = '';
    for (let i = 0; i < bytes.length; i += 3) {
      const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
      out += ALPHA[(n >> 18) & 63] + ALPHA[(n >> 12) & 63];
      if (i + 1 < bytes.length) out += ALPHA[(n >> 6) & 63];
      if (i + 2 < bytes.length) out += ALPHA[n & 63];
    }
    return out;
  },
  decode(str) {
    if (typeof str !== 'string' || str.length % 4 === 1) throw fail('BAD_BASE64');
    const vals = [];
    for (const ch of str) {
      const v = ALPHA.indexOf(ch);
      if (v < 0) throw fail('BAD_BASE64');
      vals.push(v);
    }
    const out = new Uint8Array(Math.floor((vals.length * 6) / 8));
    let acc = 0; let bits = 0; let o = 0;
    for (const v of vals) {
      acc = (acc << 6) | v; bits += 6;
      if (bits >= 8) { bits -= 8; out[o++] = (acc >> bits) & 255; acc &= (1 << bits) - 1; }
    }
    if (acc !== 0) throw fail('BAD_BASE64'); // leftover bits must be zero: one canonical form only
    return out;
  },
};

// ---- password -> authKey / unlockKey ----
const hkdfBits = async (baseKey, salt, info, bits = 256) =>
  sub().deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info: enc.encode(info) }, baseKey, bits);

// The server supplies salt and rounds: a hostile one must not get a cheap authKey to brute-force offline.
const MIN_ROUNDS = 600000;
const MAX_ROUNDS = 10000000;

async function deriveKeys(password, salt, rounds) {
  if (!(salt instanceof Uint8Array) || salt.length !== 16 || !Number.isInteger(rounds)
    || rounds < MIN_ROUNDS || rounds > MAX_ROUNDS) throw fail('BAD_KDF');
  const pw = await sub().importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const master = await sub().deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, pw, 256);
  const hk = await sub().importKey('raw', master, 'HKDF', false, ['deriveBits']);
  const authKey = new Uint8Array(await hkdfBits(hk, EMPTY, 'fcm-web-auth-v1'));
  const unlockRaw = await hkdfBits(hk, EMPTY, 'fcm-web-unlock-v1');
  const unlockKey = await sub().importKey('raw', unlockRaw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { authKey, unlockKey };
}

// ---- key pair, locked private key ----
// The privateKey returned here is extractable ONLY so lockPrivate can export it: use it for nothing else and drop it
// right after locking; the working key comes from unlockPrivate (non-extractable).
async function newKeyPair() {
  const kp = await sub().generateKey({ name: 'X25519' }, true, ['deriveBits']);
  const pub = new Uint8Array(await sub().exportKey('raw', kp.publicKey));
  return { pub, privateKey: kp.privateKey };
}

async function lockPrivate(privateKey, unlockKey) {
  const pkcs8 = await sub().exportKey('pkcs8', privateKey);
  const nonce = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await sub().encrypt({ name: 'AES-GCM', iv: nonce }, unlockKey, pkcs8));
  return concat(nonce, ct);
}

async function unlockPrivate(lockedPriv, unlockKey) {
  if (!(lockedPriv instanceof Uint8Array) || lockedPriv.length < 29) throw fail('WRONG_PASSWORD');
  try {
    const pkcs8 = await sub().decrypt({ name: 'AES-GCM', iv: lockedPriv.subarray(0, 12) }, unlockKey, lockedPriv.subarray(12));
    // non-extractable: the private key can be used but never read back out of the tab
    return await sub().importKey('pkcs8', pkcs8, { name: 'X25519' }, false, ['deriveBits']);
  } catch (e) {
    if (e && e.code === 'NO_WEBCRYPTO') throw e;
    throw fail('WRONG_PASSWORD');
  }
}

async function macPub(secret, pub) {
  const key = await sub().importKey('raw', secret, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await sub().sign('HMAC', key, pub));
}

// ---- data key (wrapped data key, format section 4) ----
async function unwrapDataKey(wrappedDk, privateKey, ownPub) {
  try {
    if (!(wrappedDk instanceof Uint8Array) || wrappedDk.length !== WRAP_LEN || wrappedDk[0] !== 1) throw 0;
    const head = wrappedDk.subarray(0, 41); // version(1) kid(8) ephPub(32): also the AAD
    const ephPub = wrappedDk.subarray(9, 41);
    const ephKey = await sub().importKey('raw', ephPub, { name: 'X25519' }, false, []);
    const shared = new Uint8Array(await sub().deriveBits({ name: 'X25519', public: ephKey }, privateKey, 256));
    if (shared.every((x) => x === 0)) throw 0; // low-order point
    const hk = await sub().importKey('raw', shared, 'HKDF', false, ['deriveBits']);
    const wrapRaw = await sub().deriveBits(
      { name: 'HKDF', hash: 'SHA-256', salt: concat(ephPub, ownPub), info: enc.encode('fcm-v1-wrap-key') }, hk, 256);
    const wrapKey = await sub().importKey('raw', wrapRaw, 'AES-GCM', false, ['decrypt']);
    const dk = await sub().decrypt(
      { name: 'AES-GCM', iv: wrappedDk.subarray(41, 53), additionalData: head }, wrapKey, wrappedDk.subarray(53));
    return new Uint8Array(dk);
  } catch { throw fail('BAD_WRAP'); }
}

// ---- extract ----
const DEFAULT_MAX_PLAIN = 1024 * 1024 * 1024;

// Reads the output piece by piece so a gzip bomb stops at maxPlain (TOO_LARGE) instead of filling memory.
// DecompressionStream itself errors on bytes after the gzip member, which the caller maps to SIZE.
async function gunzip(bytes, maxPlain) {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const parts = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > maxPlain) { await reader.cancel().catch(() => {}); throw fail('TOO_LARGE'); }
    parts.push(value);
  }
  return concat(...parts);
}

async function checkHeader(h, dataKey, { wrappedDk, ownPub }) {
  if (h.length < HEADER_LEN) {
    const magic = enc.encode('FCMBAK');
    const n = Math.min(h.length, 6);
    throw fail(same(h.subarray(0, n), magic.subarray(0, n)) ? 'TRUNCATED' : 'BAD_MAGIC');
  }
  if (!same(h.subarray(0, 6), enc.encode('FCMBAK'))) throw fail('BAD_MAGIC');
  if (h[6] !== 1 || h[7] !== 0) throw fail('BAD_VERSION');
  const chunkSize = view(h).getUint32(64, false);
  if (chunkSize < MIN_CHUNK || chunkSize > MAX_CHUNK) throw fail('TOO_LARGE_HEADER');
  const hexOf = (a) => [...a].map((x) => x.toString(16).padStart(2, '0')).join('');
  if (hexOf(h.subarray(8, 16)) !== await hex8(ownPub)) throw fail('KID');
  if (hexOf(h.subarray(16, 24)) !== await hex8(wrappedDk)) throw fail('DKID');
  const mac = await macPub(dataKey, enc.encode('fcm-kcv')); // HMAC(dataKey, "fcm-kcv")
  if (!same(h.subarray(68, 100), mac)) throw fail('KCV');
  return chunkSize;
}

// Decrypts every frame first and only returns once the trailer (size + sha256) has verified.
async function openExtract(fileBytes, dataKey, { wrappedDk, ownPub, maxPlainBytes = DEFAULT_MAX_PLAIN } = {}) {
  for (const x of [fileBytes, dataKey, wrappedDk, ownPub]) if (!(x instanceof Uint8Array)) throw fail('BAD_INPUT');
  const header = fileBytes.subarray(0, HEADER_LEN);
  const chunkSize = await checkHeader(header, dataKey, { wrappedDk, ownPub });
  const hk = await sub().importKey('raw', dataKey, 'HKDF', false, ['deriveBits']);
  const chunkRaw = await hkdfBits(hk, header.subarray(24, 56), 'fcm-v1-chunk-key');
  const chunkKey = await sub().importKey('raw', chunkRaw, 'AES-GCM', false, ['decrypt']);
  const noncePrefix = header.subarray(56, 64);

  const pieces = [];
  let pos = HEADER_LEN;
  let expected = 0;
  let prevShort = false;
  for (;;) {
    if (pos === fileBytes.length || fileBytes.length - pos < 9) throw fail('TRUNCATED');
    const head = view(fileBytes.subarray(pos, pos + 9));
    const index = head.getUint32(0, false);
    const flag = fileBytes[pos + 4];
    const len = head.getUint32(5, false);
    if (index !== expected) throw fail('REORDERED');
    if ((flag !== 0 && flag !== 1) || len > chunkSize || (flag === 0 && len === 0)) throw fail('AUTH');
    if (flag === 0 && prevShort) throw fail('AUTH'); // only the last data frame may be short
    if (fileBytes.length - (pos + 9) < len + 16) throw fail('TRUNCATED');
    const nonce = new Uint8Array(12);
    nonce.set(noncePrefix, 0);
    view(nonce).setUint32(8, index, false);
    const aad = concat(header, fileBytes.subarray(pos, pos + 4), fileBytes.subarray(pos + 4, pos + 5));
    let piece;
    try {
      piece = new Uint8Array(await sub().decrypt(
        { name: 'AES-GCM', iv: nonce, additionalData: aad }, chunkKey, fileBytes.subarray(pos + 9, pos + 9 + len + 16)));
    } catch { throw fail('AUTH'); }
    pos += 9 + len + 16;
    if (flag === 0) {
      pieces.push(piece);
      prevShort = len < chunkSize;
      expected += 1;
      continue;
    }
    if (len !== 40) throw fail('SIZE');
    if (pos !== fileBytes.length) throw fail('AUTH'); // bytes after the final frame
    let plain;
    try { plain = await gunzip(concat(...pieces), maxPlainBytes); } catch (e) { throw e.code === 'TOO_LARGE' ? e : fail('SIZE'); }
    if (BigInt(plain.length) !== view(piece).getBigUint64(32, false)) throw fail('SIZE');
    if (!same(await sha256(plain), piece.subarray(0, 32))) throw fail('SHA');
    return plain;
  }
}

export { deriveKeys, newKeyPair, lockPrivate, unlockPrivate, macPub, unwrapDataKey, openExtract, b64u };
