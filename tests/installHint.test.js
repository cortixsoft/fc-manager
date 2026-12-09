const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { readHint, clearHint } = require('../electron/installHint');

const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-hint-'));
const put = (d, content) => fs.writeFileSync(path.join(d, 'install-hint.json'), typeof content === 'string' ? content : JSON.stringify(content));

test('a valid hint is read; a main PC hint carries no address', () => {
  const d = dir();
  put(d, { v: 1, role: 'secondary', hostAddress: '192.168.1.20', hostPort: 47800 });
  assert.deepEqual(readHint(d), { role: 'secondary', hostAddress: '192.168.1.20', hostPort: 47800 });
  put(d, { v: 1, role: 'main', hostAddress: '', hostPort: 47800 });
  assert.deepEqual(readHint(d), { role: 'main', hostAddress: '', hostPort: 47800 });
});

test('a computer name is a fine address; a BOM at the start of the file is tolerated', () => {
  const d = dir();
  put(d, '﻿' + JSON.stringify({ v: 1, role: 'secondary', hostAddress: 'OFFICE-PC', hostPort: 47801 }));
  assert.deepEqual(readHint(d), { role: 'secondary', hostAddress: 'OFFICE-PC', hostPort: 47801 });
});

test('anything wrong gives null: missing, broken JSON, wrong version, wrong role, odd port, odd address, secondary without address', () => {
  assert.equal(readHint(dir()), null);
  const bad = [
    '{broken', '[]', 'null', { v: 2, role: 'main', hostAddress: '', hostPort: 47800 },
    { v: 1, role: 'admin', hostAddress: '', hostPort: 47800 }, { v: 1, role: 'main', hostAddress: '', hostPort: 0 },
    { v: 1, role: 'main', hostAddress: '', hostPort: 70000 }, { v: 1, role: 'main', hostAddress: '', hostPort: '47800' },
    { v: 1, role: 'secondary', hostAddress: 'a b', hostPort: 47800 }, { v: 1, role: 'secondary', hostAddress: '<script>', hostPort: 47800 },
    { v: 1, role: 'secondary', hostAddress: '', hostPort: 47800 }, { v: 1, role: 'secondary', hostAddress: 'x'.repeat(300), hostPort: 47800 },
  ];
  for (const b of bad) {
    const d = dir();
    put(d, b);
    assert.equal(readHint(d), null, JSON.stringify(b));
  }
});

test('clearHint removes the file and tolerates it being gone', () => {
  const d = dir();
  put(d, { v: 1, role: 'main', hostAddress: '', hostPort: 47800 });
  clearHint(d);
  assert.equal(fs.existsSync(path.join(d, 'install-hint.json')), false);
  assert.doesNotThrow(() => clearHint(d));
  assert.doesNotThrow(() => clearHint(path.join(d, 'no', 'such', 'dir')));
});

test('setupDefaultsFromHint: secondary preselects "client" with the address; main or no hint keep the usual defaults', async () => {
  const { setupDefaultsFromHint } = await import('../src/setupDefaults.mjs');
  const base = { hostAddress: '', hostPort: 47800 };
  assert.deepEqual(setupDefaultsFromHint({ role: 'secondary', hostAddress: '10.0.0.7', hostPort: 47801 }, base),
    { mode: 'client', hostAddress: '10.0.0.7', hostPort: 47801, fromInstaller: true });
  assert.deepEqual(setupDefaultsFromHint({ role: 'main', hostAddress: '', hostPort: 47800 }, base),
    { mode: 'host', hostAddress: '', hostPort: 47800, fromInstaller: true });
  assert.deepEqual(setupDefaultsFromHint(null, { hostAddress: 'old', hostPort: 47802 }), { mode: 'host', hostAddress: 'old', hostPort: 47802, fromInstaller: false });
  assert.deepEqual(setupDefaultsFromHint(undefined, base), { mode: 'host', hostAddress: '', hostPort: 47800, fromInstaller: false });
});
