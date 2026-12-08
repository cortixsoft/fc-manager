// BL-29 Task 6: the built web page obeys the server's CSP, carries SRI, has a matching hash list and is
// served by the real server. The build runs once for the whole file.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SERVER_REPO = path.join(ROOT, '..', 'fcmanager-server');
const CSP = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data:; connect-src 'self'; font-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

let built = null;
async function build() {
  if (!built) built = import('../tools/build-web.mjs').then((m) => m.buildWeb());
  return built;
}
const read = (dir, rel) => fs.readFileSync(path.join(dir, rel));
const htmlFiles = (r) => r.files.filter((f) => f.endsWith('.html'));
const assetJs = (r) => r.files.filter((f) => f.startsWith('assets/') && f.endsWith('.js'));

test('build output has the files the server expects', async () => {
  const r = await build();
  for (const f of ['index.html', 'updating.html', 'favicon.ico']) assert.ok(r.files.includes(f), f);
  assert.ok(r.files.some((f) => /^assets\/sqlite3-[\w-]+\.wasm$/.test(f)), 'hashed sqlite wasm in assets');
  assert.ok(!r.files.some((f) => /favicon-/.test(f)), 'no hashed favicon left');
  assert.ok(fs.existsSync(r.zipFile) && fs.existsSync(r.hashFile));
});

test('no inline script or style in any html', async () => {
  const r = await build();
  for (const f of htmlFiles(r)) {
    const html = read(r.dir, f).toString('utf8');
    assert.ok(!/<script\b(?![^>]*\ssrc=)/i.test(html), `${f}: inline script`);
    assert.ok(!/<style\b/i.test(html), `${f}: <style>`);
    assert.ok(!/\sstyle\s*=/i.test(html), `${f}: style attribute`);
    assert.ok(!/\son[a-z]+\s*=/i.test(html), `${f}: on* attribute`);
  }
  assert.ok(!/<(script|link)\b/i.test(read(r.dir, 'updating.html').toString('utf8')), 'updating.html needs no other file');
});

test('every script/stylesheet in index.html has a valid sha384 integrity', async () => {
  const r = await build();
  const html = read(r.dir, 'index.html').toString('utf8');
  const tags = html.match(/<(script|link)\b[^>]*>/g).filter((t) => /\ssrc=|rel="(stylesheet|modulepreload)"/.test(t));
  assert.ok(tags.length >= 2);
  for (const t of tags) {
    const url = /(?:src|href)="([^"]+)"/.exec(t)[1];
    const integrity = /integrity="(sha384-[A-Za-z0-9+/=]+)"/.exec(t);
    assert.ok(integrity, `integrity on ${url}`);
    assert.match(t, /crossorigin="anonymous"/);
    const want = 'sha384-' + crypto.createHash('sha384').update(read(r.dir, url.replace(/^\//, ''))).digest('base64');
    assert.equal(integrity[1], want, url);
  }
});

test('assets hold one script, no dynamic import, and the wasm integrity equals the wasm file', async () => {
  const r = await build();
  const js = assetJs(r);
  assert.equal(js.length, 1, js.join(','));
  const code = read(r.dir, js[0]).toString('utf8');
  assert.ok(!/[^a-zA-Z_.]import *[(]/.test(code), 'no dynamic import()');
  const wasm = r.files.find((f) => f.endsWith('.wasm'));
  const want = 'sha384-' + crypto.createHash('sha384').update(read(r.dir, wasm)).digest('base64');
  assert.ok(code.includes(want), 'wasm sha384 in the built code');
  assert.ok(code.includes('/' + wasm), 'wasm url in the built code');
});

test('the build refuses a page with a tag lacking integrity', async () => {
  const { assertAllHaveIntegrity } = await import('../tools/build-web.mjs');
  assert.throws(() => assertAllHaveIntegrity('<script type="module" src="/a.js"></script>'), /no integrity/);
  assert.throws(() => assertAllHaveIntegrity('<link rel="stylesheet" href="/a.css">'), /no integrity|no script/);
  const ok = 'integrity="sha384-abc+/=" crossorigin="anonymous"';
  assert.doesNotThrow(() => assertAllHaveIntegrity(`<script type="module" src="/a.js" ${ok}></script><link rel="stylesheet" href="/a.css" ${ok}>`));
});

test('no worker, importScripts, eval or new Function in assets', async () => {
  const r = await build();
  for (const f of assetJs(r)) {
    const js = read(r.dir, f).toString('utf8');
    assert.ok(!/\bnew\s+(Shared)?Worker\s*\(/.test(js), `${f}: Worker`);
    assert.ok(!/\bimportScripts\s*\(/.test(js), `${f}: importScripts(`);
    assert.ok(!/(^|[^.\w$])eval\s*\(/.test(js), `${f}: eval(`);
    assert.ok(!/\bnew\s+Function\s*\(/.test(js), `${f}: new Function`);
    // exceljs's es5 build (lodash, regenerator, setImmediate polyfills) keeps three Function(...) calls that never
    // run in a browser: global-object fallbacks behind globalThis/self/window, and a setImmediate given a string.
    const rest = js.replace(/Function\(`return this`\)\(\)/g, '')
      .replace(/Function\(`r`,`regeneratorRuntime = r`\)/g, '').replace(/Function\(``\+e\)/g, '');
    assert.ok(!/(^|[^.\w$])Function\s*\(/.test(rest), `${f}: Function(...)`);
  }
  assert.ok(!r.files.some((f) => /worker|opfs-async/i.test(f)), 'no worker files');
});

test('no http(s) URL to another origin in assets, except xml namespaces and doc links in comments-like strings', async () => {
  const r = await build();
  // w3.org / schema namespaces are identifiers (exceljs, svg); the rest are texts in error messages, never fetched.
  const NAMESPACE = /^https?:\/\/(www\.w3\.org|schemas\.openxmlformats\.org|schemas\.microsoft.com|purl\.org|schema\.org)\b/;
  const DOC_TEXT = /^https?:\/\/(react\.dev|rolldown\.rs|sqlite\.org\/wasm|stuk\.github\.io|github\.com\/(exceljs|zloirock|crypto-browserify|indutny|uuidjs))/;
  const bad = [];
  for (const f of r.files.filter((x) => /\.(js|css|html)$/.test(x))) {
    for (const u of read(r.dir, f).toString('utf8').match(/https?:\/\/[A-Za-z0-9._~:/?#@!$&*+,;=%-]+/g) || []) {
      if (!NAMESPACE.test(u) && !DOC_TEXT.test(u)) bad.push(`${f}: ${u}`);
    }
  }
  assert.deepEqual(bad, []);
  // No stylesheet or script ever loads from another origin.
  for (const f of htmlFiles(r)) assert.ok(!/(src|href)="https?:/i.test(read(r.dir, f).toString('utf8')), f);
});

test('hash list matches the files and the zip holds the same files', async () => {
  const r = await build();
  const hashes = JSON.parse(fs.readFileSync(r.hashFile, 'utf8'));
  assert.deepEqual(Object.keys(hashes), r.files);
  for (const f of r.files) assert.equal(hashes[f], crypto.createHash('sha256').update(read(r.dir, f)).digest('hex'), f);
  const PizZip = require('pizzip');
  const zip = new PizZip(fs.readFileSync(r.zipFile));
  const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir).sort();
  assert.deepEqual(names, r.files.map((f) => `${r.reportApi}/${f}`));
  for (const f of r.files) assert.ok(Buffer.from(zip.file(`${r.reportApi}/${f}`).asUint8Array()).equals(read(r.dir, f)), f);
});

test('app package files exclude dist-web', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.ok(pkg.build.files.length > 0);
  for (const f of pkg.build.files) assert.ok(!/dist-web/.test(f), f);
  assert.match(fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8'), /^dist-web\/?$/m);
});

// The real server (sibling repo). Skipped when that repo is not next to this one.
test('the real server serves the built page with the CSP', { skip: !fs.existsSync(path.join(SERVER_REPO, 'node_modules')) }, async (t) => {
  const r = await build();
  const { openDatabase } = require(path.join(SERVER_REPO, 'src', 'db'));
  const { buildApp } = require(path.join(SERVER_REPO, 'src', 'server'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-web-smoke-'));
  const db = openDatabase(path.join(dir, 'test.db'));
  const app = buildApp({ db, webDomain: 'test.local', webBundlesDir: path.dirname(r.dir), panelDir: dir });
  await app.ready();
  t.after(async () => { await app.close(); db.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  await app.inject({
    method: 'POST', url: '/v1/register', remoteAddress: '10.0.0.1',
    payload: { clubHostId: 'host-smoke', pcId: 'pc-smoke', role: 'host', clubName: 'Demo', pcName: 'PC', appVersion: '1.0.0' },
  });
  db.prepare('UPDATE clubs SET approved = 1, web_enabled = 1, web_name = ?').run('fcdemo');
  const get = (url) => app.inject({ method: 'GET', url, headers: { host: 'fcdemo.test.local' } });

  const page = await get('/');
  assert.equal(page.statusCode, 200);
  assert.equal(page.headers['content-security-policy'], CSP);
  assert.equal(page.body, read(r.dir, 'index.html').toString('utf8'));
  const invite = await get('/invite/abc');
  assert.equal(invite.statusCode, 200);
  assert.equal(invite.body, page.body);
  const icon = await get('/favicon.ico');
  assert.equal(icon.statusCode, 200);

  for (const f of r.files.filter((x) => x.startsWith('assets/'))) {
    const res = await get('/' + f);
    assert.equal(res.statusCode, 200, f);
    assert.ok(res.rawPayload.equals(read(r.dir, f)), `${f} served byte for byte`);
    if (f.endsWith('.wasm')) assert.equal(res.headers['content-type'], 'application/wasm');
  }
});

// A club whose latest extract asks for a report API with no installed bundle gets the highest installed bundle's
// updating.html with 503; with no bundle installed at all, a plain-text 503.
async function updatingCase(t, { install, wantApi }) {
  const r = await build();
  const { openDatabase } = require(path.join(SERVER_REPO, 'src', 'db'));
  const { buildApp } = require(path.join(SERVER_REPO, 'src', 'server'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-web-updating-'));
  const bundles = path.join(dir, 'web-bundles');
  fs.mkdirSync(bundles);
  if (install) fs.cpSync(r.dir, path.join(bundles, String(r.reportApi)), { recursive: true });
  const db = openDatabase(path.join(dir, 'test.db'));
  const app = buildApp({ db, webDomain: 'test.local', webBundlesDir: bundles, panelDir: dir });
  await app.ready();
  t.after(async () => { await app.close(); db.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  await app.inject({
    method: 'POST', url: '/v1/register', remoteAddress: '10.0.0.1',
    payload: { clubHostId: 'host-upd', pcId: 'pc-upd', role: 'host', clubName: 'Demo', pcName: 'PC', appVersion: '1.0.0' },
  });
  db.prepare('UPDATE clubs SET approved = 1, web_enabled = 1, web_name = ?').run('fcdemo');
  if (wantApi) {
    const want = wantApi(r);
    const club = db.prepare('SELECT id FROM clubs').get();
    const { lastInsertRowid: uid } = db.prepare(
      "INSERT INTO web_users (club_id, app_user_id, username, display_name, state, created_at, updated_at) VALUES (?, 1, 'anna', 'Anna', 'active', 1, 1)",
    ).run(club.id);
    db.prepare("INSERT INTO web_extracts (web_user_id, file, size, sha256, made_at, report_api, received_at) VALUES (?, 'f', 1, 'x', 'm', ?, 1)").run(uid, want);
  }
  const res = await app.inject({ method: 'GET', url: '/', headers: { host: 'fcdemo.test.local' } });
  return { r, res };
}

const HAVE_SERVER = { skip: !fs.existsSync(path.join(SERVER_REPO, 'node_modules')) };

test('the real server answers 503 with the built updating page when the wanted bundle is missing', HAVE_SERVER, async (t) => {
  const { r, res } = await updatingCase(t, { install: true, wantApi: (r) => r.reportApi + 1 });
  assert.equal(res.statusCode, 503);
  assert.equal(res.headers['content-security-policy'], CSP);
  assert.equal(res.body, read(r.dir, 'updating.html').toString('utf8'));
});

test('the real server answers 503 plain text when no bundle is installed at all', HAVE_SERVER, async (t) => {
  const { res } = await updatingCase(t, { install: false, wantApi: null });
  assert.equal(res.statusCode, 503);
  assert.match(res.headers['content-type'], /text\/plain/);
  assert.match(res.body, /being updated/);
});
