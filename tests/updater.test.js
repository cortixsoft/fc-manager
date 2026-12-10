// The automatic update (electron/updater.js): the countdown, and one automatic try a day after an update that did not
// install (nobody approved Windows' admin question) instead of restarting the Main PC every few minutes.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');
const { EventEmitter } = require('events');

const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;
const START = Date.parse('2026-12-10T09:00:00Z');

// A fresh updater.js, as after an app start, with a fake electron / electron-updater.
function start(file) {
  const auto = new EventEmitter();
  auto.installs = 0;
  auto.quitAndInstall = () => { auto.installs++; };
  auto.checkForUpdates = async () => {};
  const id = require.resolve('../electron/updater');
  delete require.cache[id];
  const load = Module._load;
  Module._load = function (name, ...rest) {
    if (name === 'electron') return { app: { isPackaged: true, getVersion: () => '1.13.0' } };
    if (name === 'electron-updater') return { autoUpdater: auto };
    return load.call(this, name, ...rest);
  };
  try {
    const updater = require(id);
    const seen = [];
    updater.setup(() => {}, { tryFile: file, onReady: (s) => seen.push(s) });
    return { updater, auto, seen };
  } finally {
    Module._load = load;
  }
}
const file = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-upd-')), 'update-try.json');

test('first time: counts down 3 minutes, notes the try on disk, installs', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: START });
  const f = file();
  const a = start(f);
  a.auto.emit('update-downloaded', { version: '1.14.0' });
  assert.equal(a.updater.getStatus().installAt, START + 3 * MIN);
  assert.ok(!fs.existsSync(f));
  t.mock.timers.tick(3 * MIN);
  assert.equal(a.auto.installs, 1);
  assert.equal(JSON.parse(fs.readFileSync(f, 'utf8')).version, '1.14.0');
});

test('started again without the update: no countdown for a day, «Update now» works, then it tries again', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: START });
  const f = file();
  const a = start(f);
  a.auto.emit('update-downloaded', { version: '1.14.0' });
  t.mock.timers.tick(3 * MIN);
  const b = start(f);
  b.auto.emit('update-downloaded', { version: '1.14.0' });
  assert.deepEqual([b.updater.getStatus().state, b.updater.getStatus().installAt, b.updater.getStatus().notInstalled], ['ready', null, true]);
  assert.equal(b.seen[0].notInstalled, true);
  t.mock.timers.tick(DAY - MIN);
  assert.equal(b.auto.installs, 0);
  t.mock.timers.tick(MIN);
  assert.ok(b.updater.getStatus().installAt > Date.now());
  assert.equal(b.updater.getStatus().notInstalled, false);
  t.mock.timers.tick(3 * MIN);
  assert.equal(b.auto.installs, 1);
  const c = start(f);
  c.auto.emit('update-downloaded', { version: '1.14.0' });
  c.updater.install();
  assert.equal(c.auto.installs, 1);
});

test('a newer version than the one that failed counts down as usual', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: START });
  const f = file();
  fs.writeFileSync(f, JSON.stringify({ version: '1.14.0', at: START - MIN }));
  const a = start(f);
  a.auto.emit('update-downloaded', { version: '1.15.0' });
  assert.equal(a.updater.getStatus().installAt, START + 3 * MIN);
});

test('a clock that was ahead when it was tried never blocks updates for longer than a day', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: START });
  const f = file();
  fs.writeFileSync(f, JSON.stringify({ version: '1.14.0', at: START + 400 * DAY }));
  const a = start(f);
  a.auto.emit('update-downloaded', { version: '1.14.0' });
  t.mock.timers.tick(DAY);
  t.mock.timers.tick(3 * MIN);
  assert.equal(a.auto.installs, 1);
});
