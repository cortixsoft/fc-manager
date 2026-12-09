const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { createSigner, defaultSigner, keyPayload, activationPayload } = require('./helpers/licenceKeys');
const { parseKey, parseActivation, verifyText, readKey, readActivation } = require('../electron/licence/format');

const { publicKeyPem: PUB, makeKey, makeActivation } = defaultSigner;

test('valid key verifies and returns the payload', () => {
  const r = readKey(makeKey(keyPayload()), PUB);
  assert.equal(r.ok, true);
  assert.deepEqual(r.payload, keyPayload());
});

test('one changed letter gives BAD_SIGNATURE', () => {
  const [p, , sig] = makeKey(keyPayload({ maxPcs: 1 })).split('.');
  // the payload edited (1 PC → unlimited) with the old signature kept
  const edited = Buffer.from(JSON.stringify(keyPayload({ maxPcs: null }))).toString('base64url');
  assert.deepEqual(readKey([p, edited, sig].join('.'), PUB), { ok: false, error: 'BAD_SIGNATURE' });
  // and one changed letter in the signature
  const bad = sig.slice(0, 5) + (sig[5] === 'A' ? 'B' : 'A') + sig.slice(6);
  assert.deepEqual(readKey(makeKey(keyPayload()).replace(/\.[^.]+$/, '.' + bad), PUB), { ok: false, error: 'BAD_SIGNATURE' });
});

test('key wrapped in 5-char blocks, with spaces, newlines, a trailing newline and a zero-width space still verifies', () => {
  const text = makeKey(keyPayload({ club: 'Ուղղակի ակումբ' }));
  const wrapped = text.match(/.{1,5}/g).join(' ').replace(/ (.{5}) /g, ' $1\r\n') + '​\n';
  const r = readKey(wrapped, PUB);
  assert.equal(r.ok, true);
  assert.equal(r.payload.club, 'Ուղղակի ակումբ');
});

test('text without the FCL1. prefix gives BAD_FORMAT', () => {
  assert.deepEqual(readKey('hello', PUB), { ok: false, error: 'BAD_FORMAT' });
  assert.deepEqual(readKey('', PUB), { ok: false, error: 'BAD_FORMAT' });
  assert.deepEqual(readKey(null, PUB), { ok: false, error: 'BAD_FORMAT' });
});

test('an activation text is rejected by readKey and a key by readActivation', () => {
  assert.equal(readKey(makeActivation(activationPayload()), PUB).error, 'BAD_FORMAT');
  assert.equal(readActivation(makeKey(keyPayload()), PUB).error, 'BAD_FORMAT');
  assert.equal(readActivation(makeActivation(activationPayload()), PUB).ok, true);
});

test('a signature made by another key gives BAD_SIGNATURE', () => {
  const other = createSigner();
  assert.equal(readKey(other.makeKey(keyPayload()), PUB).error, 'BAD_SIGNATURE');
  assert.equal(verifyText(other.makeKey(keyPayload()), PUB), false);
  assert.equal(verifyText(makeKey(keyPayload()), PUB), true);
});

test('a payload with v:2 gives BAD_FORMAT', () => {
  assert.equal(readKey(makeKey(keyPayload({ v: 2 })), PUB).error, 'BAD_FORMAT');
  assert.equal(readActivation(makeActivation(activationPayload({ v: 2 })), PUB).error, 'BAD_FORMAT');
});

test('a payload that is not JSON gives BAD_FORMAT', () => {
  assert.equal(parseKey('FCL1.bm90IGpzb24.AAAA').ok, false);
  assert.equal(parseActivation('FCA1.bm90IGpzb24.AAAA').ok, false);
});

test('the shared vector (also reproduced by the server tests) verifies with its own public key', () => {
  const v = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'licence-vectors.json'), 'utf8'));
  const r = readKey(v.key, v.publicKeyPem);
  assert.equal(r.ok, true);
  assert.deepEqual(r.payload, v.payload);
  assert.equal(readActivation(v.activation, v.publicKeyPem).ok, true);
});
