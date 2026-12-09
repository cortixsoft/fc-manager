// The licence PUBLIC key (ECDSA P-256). The private half lives only on the VPS (/etc/cortixsoft-licence/licence-signing.pem)
// and in the owner's offline backups. A public key can check a licence but never make one.
// Also copied to installer/publicKey.pem: run `npm run installer:key` after changing this.
module.exports = { PUBLIC_KEY_PEM: "-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEpJhiP6JquvjZdeGXstY3B6jYWWSN\nAP+326u37OpIeE2SiWzK1XDHPH3Cp4/h8k4oM39hrEerucWUT2ZMHm7VdA==\n-----END PUBLIC KEY-----\n" };
