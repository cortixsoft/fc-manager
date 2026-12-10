// Where an install or update goes, and what happens when nobody answers Windows' admin question. Runs the real
// build/installer.nsh macros inside electron-builder's templates (tools/nsis-harness/mode.nsi); only UAC is faked.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync, execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const cache = path.join(process.env.LOCALAPPDATA || '', 'electron-builder', 'Cache');
function find(prefix, rel) {
  try {
    for (const a of fs.readdirSync(cache).filter((n) => n.startsWith(prefix))) for (const b of fs.readdirSync(path.join(cache, a))) {
      const p = path.join(cache, a, b, rel);
      if (fs.existsSync(p)) return p;
    }
  } catch { /* none */ }
  return null;
}
const makensis = find('nsis-', 'makensis.exe');
const plugins = find('nsis-resources-', path.join('plugins', 'x86-unicode'));
const opts = { skip: !(makensis && plugins) && 'cached NSIS not found' };
const GUID = `fcm-harness-${process.pid}`;
const REG = `HKCU\\Software\\${GUID}`;
const APP = 'FCM harness.exe';

let built = null;
function build() {
  if (built) return built;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-mode-'));
  const make = (script, out, defs) => {
    const r = spawnSync(makensis, ['/V2', '/WX', `/DOUT=${out}`, ...defs, path.join(ROOT, 'tools', 'nsis-harness', script)], { encoding: 'utf8' });
    assert.equal(r.status, 0, (r.stdout || '') + (r.stderr || ''));
    return out;
  };
  built = {
    setup: make('mode.nsi', path.join(dir, 'fcm-mode.exe'), [
      `/DPROJECT_DIR=${ROOT}`, `/DPLUGINS=${plugins}`, `/DAPP_GUID=${GUID}`,
      `/DTEMPLATES=${path.join(ROOT, 'node_modules', 'app-builder-lib', 'templates', 'nsis')}`,
      ...(pkg.build.nsis.selectPerMachineByDefault ? ['/DALL_USERS_DEFAULT'] : []),
    ]),
    app: make('app.nsi', path.join(dir, 'app.exe'), []),
  };
  return built;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function run(t, { args = [], uac = [1223, 0, 0], admin = false, perUser = false, appRunning = false } = {}) {
  const b = build();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-run-'));
  const inst = path.join(dir, 'installed');
  fs.mkdirSync(inst);
  fs.copyFileSync(b.setup, path.join(dir, 'fcm-mode.exe'));
  fs.copyFileSync(b.app, path.join(inst, APP));
  if (perUser) {
    execFileSync('reg', ['add', REG, '/v', 'InstallLocation', '/d', inst, '/f', '/reg:64']);
    t.after(() => execFileSync('reg', ['delete', REG, '/f', '/reg:64']));
  }
  if (appRunning) {
    spawn(path.join(inst, APP), ['/WAIT'], { stdio: 'ignore' });
    await sleep(1000);
  }
  const env = { ...process.env, FCM_UAC0: String(uac[0]), FCM_UAC1: String(uac[1]), FCM_UAC2: String(uac[2]), FCM_ADMIN: admin ? '1' : '' };
  // No registry entry for all users can be written without admin rights: /D= stands for the installed folder.
  const r = spawnSync(path.join(dir, 'fcm-mode.exe'), ['/S', ...args, ...(perUser ? [] : [`/D=${inst}`])], { env, timeout: 90000, windowsVerbatimArguments: true });
  assert.equal(r.error, undefined);
  await sleep(1500);
  const read = (f, enc = 'utf8') => { try { return fs.readFileSync(path.join(dir, f), enc); } catch { return null; } };
  const result = read('result.txt', 'utf16le');
  return { inst, asked: read('elevate.txt') === 'asked', mode: result && result.split('|')[0], dir: result && result.split('|')[1], app: (read(path.join('installed', 'app.log')) || '').split('\n').filter(Boolean) };
}
const UPDATE = ['--updated', '--force-run'];

test('the build asks for admin rights itself, so a per-user install can be updated where it is', () => {
  assert.notEqual(pkg.build.nsis.perMachine, true);
  assert.equal(pkg.build.nsis.selectPerMachineByDefault, true);
});

test('updating a per-user install: same folder, no admin question', opts, async (t) => {
  const r = await run(t, { args: UPDATE, perUser: true });
  assert.deepEqual([r.asked, r.mode, r.dir], [false, 'CurrentUser', r.inst]);
});

test('a new install goes to all users and asks for admin rights before it starts', opts, async (t) => {
  const r = await run(t, { uac: [0, 1, 0] });
  assert.deepEqual([r.asked, r.mode], [true, null]); // the elevated copy does the work, this one stops
  const admin = await run(t, { admin: true });
  assert.deepEqual([admin.asked, admin.mode], [false, 'all']);
});

test('update of an all-users install, admin question declined or timed out: the old app is started again', opts, async (t) => {
  const r = await run(t, { args: UPDATE });
  assert.deepEqual([r.asked, r.mode, r.app], [true, null, ['start', 'end']]);
});

test('the old app still closing: it is started only after it is gone (one copy at a time)', opts, async (t) => {
  const r = await run(t, { args: UPDATE, appRunning: true });
  assert.deepEqual(r.app, ['start', 'end', 'start', 'end']);
});

test('the elevated copy failed: the old app is started again; it succeeded: not started twice', opts, async (t) => {
  assert.deepEqual((await run(t, { args: UPDATE, uac: [0, 1, 2] })).app, ['start', 'end']);
  assert.deepEqual((await run(t, { args: UPDATE, uac: [0, 1, 0] })).app, []);
});

test('an update while quitting (no restart asked), or a plain silent install: a declined question starts nothing', opts, async (t) => {
  assert.deepEqual((await run(t, { args: ['--updated'] })).app, []);
  assert.deepEqual((await run(t, {})).app, []);
});
