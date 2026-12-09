// The licence PUBLIC key (ECDSA P-256). PLACEHOLDER: a throw-away test key whose private half is not kept anywhere.
// Plan 2 generates the real pair on the VPS (private key stays there); replace this value before any release that
// enforces licences. A public key can check a licence but never make one.
module.exports = { PUBLIC_KEY_PEM: "-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAExdpx9cX7oxCpr0EPN0tTuYQ+YUXu\nxsSxHeSSL9NCCtGiH4bi6ruzxmtTJ+VlXwx3FdYCKuYZ7jSQHb06IJ12Pw==\n-----END PUBLIC KEY-----\n" };
