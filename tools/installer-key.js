// Writes installer/publicKey.pem from electron/licence/publicKey.js, so the installer checks keys against the SAME public
// key as the app. Run before building the installer: npm run installer:key
const fs = require('fs');
const path = require('path');
const { PUBLIC_KEY_PEM } = require('../electron/licence/publicKey');

const out = path.join(__dirname, '..', 'installer', 'publicKey.pem');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, PUBLIC_KEY_PEM);
console.log(`wrote ${out}`);
