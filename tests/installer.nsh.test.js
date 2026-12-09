// Compile check of build/installer.nsh with the NSIS that electron-builder caches (skipped when it is not there),
// plus text checks that need no compiler. The pages themselves can only be seen in a built installer.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const NSH = path.join(ROOT, 'build', 'installer.nsh');
const cache = path.join(process.env.LOCALAPPDATA || '', 'electron-builder', 'Cache');
function findMakensis() {
  try {
    for (const a of fs.readdirSync(cache).filter((n) => n.startsWith('nsis-'))) for (const b of fs.readdirSync(path.join(cache, a))) {
      const p = path.join(cache, a, b, 'makensis.exe');
      if (fs.existsSync(p)) return p;
    }
  } catch { /* none */ }
  return null;
}

test('installer.nsh starts with a UTF-8 byte order mark (Armenian text)', () => {
  assert.deepEqual([...fs.readFileSync(NSH).subarray(0, 3)], [0xef, 0xbb, 0xbf]);
});

test('every LangString has an English (1033) and an Armenian (1067) text', () => {
  const src = fs.readFileSync(NSH, 'utf8');
  const by = {};
  for (const m of src.matchAll(/^\s*LangString (\w+) (1033|1067) "(.*)"/gm)) (by[m[1]] ||= {})[m[2]] = m[3];
  assert.ok(Object.keys(by).length > 30);
  for (const [k, v] of Object.entries(by)) {
    assert.ok(v[1033], `${k} has no English`);
    assert.ok(v[1067] && /[Ա-֏]/.test(v[1067]), `${k} has no Armenian text`);
  }
});

test('installer.nsh compiles with makensis', { skip: !findMakensis() && 'cached makensis not found' }, () => {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-nsis-')), 'h.exe');
  const r = spawnSync(findMakensis(), ['/V2', '/WX', `/DOUT=${out}`, `/DPROJECT_DIR=${ROOT}`, path.join(ROOT, 'tools', 'nsis-harness', 'harness.nsi')], { encoding: 'utf8' });
  assert.equal(r.status, 0, (r.stdout || '') + (r.stderr || ''));
  assert.ok(fs.existsSync(out));
});

test('manual host check disables Next before it checks and never overwrites the chosen address with a bad text', () => {
  const src = fs.readFileSync(NSH, 'utf8');
  const fn = src.slice(src.indexOf('Function FcmManualCheck'), src.indexOf('Function FcmFindPage'));
  assert.ok(fn.includes('${NSD_GetText} $FcmHostBox $FcmType'), 'typed text goes to a temp variable');
  assert.ok(!fn.includes('${NSD_GetText} $FcmHostBox $FcmHostAddr'));
  assert.ok(fn.indexOf('StrCpy $FcmHostOk 0') < fn.indexOf('Call FcmStart'), 'Next is off before the check runs');
});

test('searching never blocks the window: pages start the helper in the background and poll for its answer', () => {
  const src = fs.readFileSync(NSH, 'utf8');
  for (const name of ['FcmKeyCheck', 'FcmDoFind', 'FcmManualCheck']) {
    const fn = src.slice(src.indexOf(`Function ${name}`), src.indexOf('FunctionEnd', src.indexOf(`Function ${name}`)));
    assert.ok(fn.includes('Call FcmStart'), `${name} starts a background run`);
    assert.ok(!fn.includes('Call FcmRun'), `${name} does not wait for the helper`);
  }
  assert.ok(src.includes('ExecShell "open"') && src.includes('SW_HIDE'), 'helper is started without waiting');
  assert.ok(src.includes('NSD_CreateTimer} FcmPoll') && src.includes('msctls_progress32'), 'timer polls, progress bar shown');
});
