// The window (src/lib.js), the network layer and the service each decide which RPC methods only read.
// If the window's list misses one, every call to it refreshes the window, and a screen that reads it
// reloads endlessly (1.12.1: «Գնացուցակ» called prices.pending ~1000 times a second).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const listIn = (file) => {
  const m = /const READ_ONLY = (\/.+\/);/.exec(fs.readFileSync(path.join(root, file), 'utf8'));
  assert.ok(m, `READ_ONLY not found in ${file}`);
  return m[1];
};

test('window, network and service agree on which methods only read', () => {
  const service = listIn('electron/service.js');
  assert.strictEqual(listIn('src/lib.js'), service);
  assert.strictEqual(listIn('electron/network.js'), service);
});

test('reads used by screens through useRpc are on the window list', () => {
  const re = new RegExp(listIn('src/lib.js').slice(1, -1));
  for (const m of ['prices.pending', 'prices.preview', 'students.history', 'automations.runs', 'settings.get']) {
    assert.ok(re.test(m), `${m} must count as a read`);
  }
  assert.ok(!re.test('prices.schedule'));
  assert.ok(!re.test('settings.update'));
});
