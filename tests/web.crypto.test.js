const { test, before } = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const format = require('../electron/copies/format');

let C; // the browser module, loaded as ESM from the CJS runner
before(async () => { C = await import('../web/src/crypto.mjs'); });

const hex = (u8) => Buffer.from(u8).toString('hex');
const SALT = new Uint8Array(16).fill(1);

test('deriveKeys matches node:crypto pbkdf2 + hkdf; authKey differs from unlockKey', async () => {
  const master = crypto.pbkdf2Sync('correct horse', Buffer.from(SALT), 600000, 32, 'sha256');
  const hk = (info) => Buffer.from(crypto.hkdfSync('sha256', master, Buffer.alloc(0), info, 32));
  const { authKey, unlockKey } = await C.deriveKeys('correct horse', SALT, 600000);
  assert.strictEqual(authKey.length, 32);
  assert.strictEqual(hex(authKey), hk('fcm-web-auth-v1').toString('hex'));
  assert.notStrictEqual(hk('fcm-web-auth-v1').toString('hex'), hk('fcm-web-unlock-v1').toString('hex'));
  // unlockKey is the AES key from the other info string: it must decrypt what node encrypts with it
  const nonce = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', hk('fcm-web-unlock-v1'), nonce);
  const ct = Buffer.concat([c.update('hello'), c.final(), c.getAuthTag()]);
  const pt = await globalThis.crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, unlockKey, ct);
  assert.strictEqual(Buffer.from(pt).toString(), 'hello');
});

test('lock/unlock round-trip; wrong password -> WRONG_PASSWORD; length 60..128', async () => {
  const { unlockKey } = await C.deriveKeys('pw one', SALT, 1000);
  const other = await C.deriveKeys('pw two', SALT, 1000);
  const { pub, privateKey } = await C.newKeyPair();
  assert.strictEqual(pub.length, 32);
  const locked = await C.lockPrivate(privateKey, unlockKey);
  assert.ok(locked.length >= 60 && locked.length <= 128, `len ${locked.length}`);
  assert.ok(C.b64u.encode(locked).length <= 171);
  const back = await C.unlockPrivate(locked, unlockKey);
  assert.strictEqual(back.extractable, false);
  await assert.rejects(C.unlockPrivate(locked, other.unlockKey), { code: 'WRONG_PASSWORD' });
});

test('macPub equals node HMAC-SHA256', async () => {
  const secret = crypto.randomBytes(16);
  const { pub } = await C.newKeyPair();
  const mac = await C.macPub(new Uint8Array(secret), pub);
  assert.strictEqual(hex(mac), crypto.createHmac('sha256', secret).update(pub).digest('hex'));
  assert.strictEqual(mac.length, 32);
});

test('b64u: strict, no padding, sizes as the server checks', () => {
  for (const [n, chars] of [[32, 43], [16, 22], [101, 135]]) {
    const b = crypto.randomBytes(n);
    const s = C.b64u.encode(new Uint8Array(b));
    assert.strictEqual(s.length, chars);
    assert.strictEqual(s, b.toString('base64url'));
    assert.deepStrictEqual(Buffer.from(C.b64u.decode(s)), b);
  }
  for (const bad of ['AA==', 'A', 'AB+/', 'AB ', 'AB=', 'AAB']) { // 'AAB': non-zero trailing bits
    assert.throws(() => C.b64u.decode(bad), { code: 'BAD_BASE64' }, bad);
  }
});

// ---- extract fixtures ----
let tmp;
async function fixture({ chunkSize = 1024 } = {}) {
  tmp ||= fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-webcrypto-'));
  const src = path.join(tmp, 'src.db');
  const dst = path.join(tmp, `dst-${crypto.randomBytes(4).toString('hex')}.fcmbak`);
  fs.rmSync(src, { force: true });
  const db = new DatabaseSync(src);
  db.exec('CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT)');
  const ins = db.prepare('INSERT INTO t (v) VALUES (?)');
  for (let i = 0; i < 400; i++) ins.run(crypto.randomBytes(24).toString('hex'));
  db.close();
  const plain = fs.readFileSync(src);
  const { pub, privateKey } = await C.newKeyPair();
  const dataKey = format.makeDataKey();
  const wrapped = format.wrapDataKey(dataKey, Buffer.from(pub));
  await format.encryptDatabaseFile({
    srcFile: src, dstFile: dst, dataKey, kid: format.kidOf(Buffer.from(pub)), dkId: format.dkIdOf(wrapped), chunkSize,
  });
  return { plain, pub, privateKey, wrapped: new Uint8Array(wrapped), file: new Uint8Array(fs.readFileSync(dst)) };
}

test('app-encrypted extract opens in the browser code (multi-frame)', async () => {
  const f = await fixture();
  assert.ok(f.file.length > 100 + 3 * 1000, 'several frames expected');
  const dk = await C.unwrapDataKey(f.wrapped, f.privateKey, f.pub);
  assert.strictEqual(dk.length, 32);
  const out = await C.openExtract(f.file, dk, { wrappedDk: f.wrapped, ownPub: f.pub });
  assert.deepStrictEqual(Buffer.from(out), f.plain);
});

test('wrapped key for another pub -> BAD_WRAP; other user data key -> KCV/KID/DKID', async () => {
  const f = await fixture();
  const g = await fixture();
  await assert.rejects(C.unwrapDataKey(g.wrapped, f.privateKey, f.pub), { code: 'BAD_WRAP' });
  await assert.rejects(C.unwrapDataKey(f.wrapped.subarray(0, 100), f.privateKey, f.pub), { code: 'BAD_WRAP' });
  const dkF = await C.unwrapDataKey(f.wrapped, f.privateKey, f.pub);
  await assert.rejects(C.openExtract(g.file, dkF, { wrappedDk: g.wrapped, ownPub: g.pub }), { code: 'KCV' });
  await assert.rejects(C.openExtract(g.file, dkF, { wrappedDk: g.wrapped, ownPub: f.pub }), { code: 'KID' });
  await assert.rejects(C.openExtract(f.file, dkF, { wrappedDk: g.wrapped, ownPub: f.pub }), { code: 'DKID' });
});

test('tampering never returns bytes and throws the documented code', async () => {
  const f = await fixture();
  const dk = await C.unwrapDataKey(f.wrapped, f.privateKey, f.pub);
  const opts = { wrappedDk: f.wrapped, ownPub: f.pub };
  const expectCode = async (bytes, code) => assert.rejects(C.openExtract(bytes, dk, opts), { code });
  const flip = (i) => { const b = f.file.slice(); b[i] ^= 1; return b; };

  await expectCode(flip(0), 'BAD_MAGIC');
  await expectCode(flip(6), 'BAD_VERSION');
  await expectCode(flip(7), 'BAD_VERSION');
  await expectCode(flip(8), 'KID');
  await expectCode(flip(16), 'DKID');
  await expectCode(flip(70), 'KCV');
  await expectCode(flip(30), 'AUTH');   // salt -> other chunk key
  await expectCode(flip(100 + 9 + 5), 'AUTH'); // inside the first frame's ciphertext
  await expectCode(flip(f.file.length - 1), 'AUTH'); // trailer frame tag
  await expectCode(flip(f.file.length - 50), 'AUTH'); // trailer frame ciphertext
  await expectCode(f.file.subarray(0, 50), 'TRUNCATED');
  await expectCode(f.file.subarray(0, 100), 'TRUNCATED');
  await expectCode(f.file.subarray(0, f.file.length - 1), 'TRUNCATED'); // inside the trailer frame
  await expectCode(f.file.subarray(0, f.file.length - 9 - 40 - 16), 'TRUNCATED'); // trailer frame dropped
  await expectCode(concatU8(f.file, new Uint8Array([0])), 'AUTH'); // bytes after the final frame

  // swap frames 0 and 1 (both full-size)
  const fs0 = 100; const flen = 9 + 1024 + 16;
  const swapped = f.file.slice();
  swapped.set(f.file.subarray(fs0 + flen, fs0 + 2 * flen), fs0);
  swapped.set(f.file.subarray(fs0, fs0 + flen), fs0 + flen);
  await expectCode(swapped, 'REORDERED');
  // drop frame 0 (index of the next is 1, expected 0)
  await expectCode(concatU8(f.file.subarray(0, fs0), f.file.subarray(fs0 + flen)), 'REORDERED');
});

function concatU8(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

test('trailer size/sha mismatches are caught (authentic frames, wrong trailer)', async () => {
  // Build a file with a correct gzip body but a wrong trailer by re-sealing with the same keys.
  const f = await fixture({ chunkSize: 1 << 20 });
  const dk = await C.unwrapDataKey(f.wrapped, f.privateKey, f.pub);
  const header = Buffer.from(f.file.subarray(0, 100));
  const chunkKey = Buffer.from(crypto.hkdfSync('sha256', Buffer.from(dk), header.subarray(24, 56), 'fcm-v1-chunk-key', 32));
  const frameLen = 9 + header.readUInt32BE(64);
  const first = Buffer.from(f.file.subarray(100, f.file.length)); // single data frame + trailer frame
  const dataFrameBytes = first.readUInt32BE(5) + 9 + 16;
  const dataFrame = first.subarray(0, dataFrameBytes);
  assert.ok(frameLen > 0);
  const seal = (trailer) => {
    const nonce = Buffer.alloc(12); header.copy(nonce, 0, 56, 64); nonce.writeUInt32BE(1, 8);
    const c = crypto.createCipheriv('aes-256-gcm', chunkKey, nonce);
    c.setAAD(Buffer.concat([header, Buffer.from([0, 0, 0, 1, 1])]));
    const ct = Buffer.concat([c.update(trailer), c.final()]);
    const head = Buffer.alloc(9); head.writeUInt32BE(1, 0); head[4] = 1; head.writeUInt32BE(trailer.length, 5);
    return new Uint8Array(Buffer.concat([header, dataFrame, head, ct, c.getAuthTag()]));
  };
  const good = Buffer.from(f.file.subarray(f.file.length - 40 - 16)); // encrypted trailer: rebuild plain instead
  assert.ok(good.length);
  const sha = crypto.createHash('sha256').update(f.plain).digest();
  const mk = (s, size) => { const t = Buffer.alloc(40); s.copy(t, 0); t.writeBigUInt64BE(BigInt(size), 32); return t; };
  const opts = { wrappedDk: f.wrapped, ownPub: f.pub };
  assert.deepStrictEqual(Buffer.from(await C.openExtract(seal(mk(sha, f.plain.length)), dk, opts)), f.plain);
  await assert.rejects(C.openExtract(seal(mk(sha, f.plain.length + 1)), dk, opts), { code: 'SIZE' });
  await assert.rejects(C.openExtract(seal(mk(crypto.randomBytes(32), f.plain.length)), dk, opts), { code: 'SHA' });
  await assert.rejects(C.openExtract(seal(Buffer.alloc(39)), dk, opts), { code: 'SIZE' });
});
