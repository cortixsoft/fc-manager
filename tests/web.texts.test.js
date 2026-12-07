// BL-29 Plan 4 Task 5: the web page's texts and the invite-link helper.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('every web.* key exists in en and hy and no value is empty', async () => {
  const { dictionaries } = await import('../electron/locales.mjs');
  const keys = new Set([...Object.keys(dictionaries.en), ...Object.keys(dictionaries.hy)].filter((k) => k.startsWith('web.')));
  assert.ok(keys.size > 60);
  for (const k of keys) {
    for (const lang of ['en', 'hy']) {
      const v = dictionaries[lang][k];
      assert.ok(typeof v === 'string' && v.trim(), `${lang} ${k}`);
    }
  }
});

test('every t(...) key used by the web screens exists in both languages', async () => {
  const { dictionaries } = await import('../electron/locales.mjs');
  const dir = path.join(__dirname, '..', 'web', 'src');
  const files = [path.join(dir, 'App.jsx'), ...fs.readdirSync(path.join(dir, 'screens')).map((f) => path.join(dir, 'screens', f))];
  for (const f of files) {
    for (const m of fs.readFileSync(f, 'utf8').matchAll(/\bt\('([\w.]+)'/g)) {
      assert.ok(dictionaries.en[m[1]], `en ${m[1]} (${path.basename(f)})`);
      assert.ok(dictionaries.hy[m[1]], `hy ${m[1]} (${path.basename(f)})`);
    }
  }
});

test('invite reads #secret once and clears it', async () => {
  const { takeInviteFromLocation } = await import('../web/src/inviteLocation.mjs');
  const calls = [];
  const history = { replaceState: (...a) => calls.push(a) };
  const loc = { pathname: '/invite/abc123', hash: '#s3cr3t_-X', search: '' };
  assert.deepEqual(takeInviteFromLocation(loc, history), { inviteId: 'abc123', secret: 's3cr3t_-X' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0][2], '/invite/abc123'); // the secret is gone from the address bar
  // the same helper reads nothing on a second call once the caller's location lost the hash
  loc.hash = '';
  assert.deepEqual(takeInviteFromLocation(loc, history), { inviteId: 'abc123', secret: '' });
});

test('takeInviteFromLocation: not an invite path, and odd ids', async () => {
  const { takeInviteFromLocation } = await import('../web/src/inviteLocation.mjs');
  const history = { replaceState: () => assert.fail('must not touch history') };
  assert.equal(takeInviteFromLocation({ pathname: '/', hash: '' }, history), null);
  assert.equal(takeInviteFromLocation({ pathname: '/invite/', hash: '#x' }, history), null);
  assert.equal(takeInviteFromLocation({ pathname: '/invite/a/b', hash: '#x' }, history), null);
});

test('web html files have no inline script, style or style attribute', () => {
  const root = path.join(__dirname, '..', 'web');
  for (const f of ['index.html', 'updating.html']) {
    const html = fs.readFileSync(path.join(root, f), 'utf8');
    assert.ok(!/<script(?![^>]*\bsrc=)/i.test(html), `${f}: inline script`);
    assert.ok(!/<style/i.test(html), `${f}: <style>`);
    assert.ok(!/\sstyle\s*=/i.test(html), `${f}: style attribute`);
    assert.ok(!/\son\w+\s*=/i.test(html), `${f}: on* handler`);
  }
  assert.ok(/src="\/src\/main\.jsx"/.test(fs.readFileSync(path.join(root, 'index.html'), 'utf8')));
});

test('web-only screens use no style props', () => {
  const dir = path.join(__dirname, '..', 'web', 'src');
  const files = [path.join(dir, 'App.jsx'), ...fs.readdirSync(path.join(dir, 'screens')).map((f) => path.join(dir, 'screens', f))];
  for (const f of files) assert.ok(!/style=\{/.test(fs.readFileSync(f, 'utf8')), path.basename(f));
});

test('nothing in the web sources writes browser storage', () => {
  const dir = path.join(__dirname, '..', 'web', 'src');
  const all = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : all.push(path.join(d, e.name))));
  walk(dir);
  for (const f of all.filter((x) => /\.(jsx?|mjs)$/.test(x))) {
    assert.ok(!/localStorage|sessionStorage|indexedDB|document\.cookie|caches\./.test(fs.readFileSync(f, 'utf8')), path.basename(f));
  }
});

test('I3: wheel and scroll count as activity (passive, capture)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'web', 'src', 'App.jsx'), 'utf8');
  const list = /const ACTIVITY_EVENTS = \[([^\]]*)\]/.exec(src)[1];
  for (const e of ['mousemove', 'keydown', 'pointerdown', 'touchstart', 'wheel', 'scroll']) assert.ok(list.includes(`'${e}'`), e);
  assert.ok(/passive: true, capture: true/.test(src));
});

test('a loggedOut state reloads the page', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'web', 'src', 'App.jsx'), 'utf8');
  assert.ok(/loggedOut/.test(src) && /location\.reload\(\)/.test(src));
});

test('every web.page.* key written anywhere in web/src (ternaries, maps) exists in both languages', async () => {
  const { dictionaries } = await import('../electron/locales.mjs');
  const { ERROR_KEYS } = await import('../web/src/errorText.mjs');
  const found = new Set(Object.values(ERROR_KEYS));
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) return walk(p);
    if (/\.(jsx|mjs)$/.test(e.name)) for (const m of fs.readFileSync(p, 'utf8').matchAll(/'(web\.page\.[\w.]+)'/g)) found.add(m[1]);
    return undefined;
  });
  walk(path.join(__dirname, '..', 'web', 'src'));
  assert.ok(found.size > 40);
  for (const k of found) {
    assert.ok(dictionaries.en[k], `en ${k}`);
    assert.ok(dictionaries.hy[k], `hy ${k}`);
  }
});

test('errorKey falls back to the unexpected text; fmtMadeAt formats and tolerates junk', async () => {
  const { errorKey, fmtMadeAt } = await import('../web/src/errorText.mjs');
  assert.equal(errorKey({ code: 'LOGIN_FAILED' }), 'web.page.errLogin');
  assert.equal(errorKey({ code: 'WHATEVER' }), 'web.page.errUnexpected');
  assert.equal(errorKey(null), 'web.page.errUnexpected');
  assert.equal(fmtMadeAt('2026-12-07T14:30:05+04:00'), '07.12.2026, 14:30');
  assert.equal(fmtMadeAt('junk'), '');
  assert.equal(fmtMadeAt(null), '');
});
