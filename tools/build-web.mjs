// `npm run build:web`: builds the browser page for the web reports (BL-29) into dist-web/<REPORT_API>/, adds SRI to
// index.html, writes the hash list and the zip that the owner uploads to the server's web-bundles folder.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sha = (buf, alg, enc) => crypto.createHash(alg).update(buf).digest(enc);

// All files under dir as sorted posix-style relative paths.
export function listFiles(dir, base = dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listFiles(full, base));
    else out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out.sort();
}

// Adds integrity + crossorigin to every <script src> and stylesheet / modulepreload <link> of the page.
export function addIntegrity(html, dir) {
  const integrityOf = (url) => {
    const file = path.join(dir, decodeURIComponent(url.replace(/^\//, '')));
    return 'sha384-' + sha(fs.readFileSync(file), 'sha384', 'base64');
  };
  const tag = (open, urlAttr) => open.replace(/\s+(integrity|crossorigin)(=("[^"]*"|'[^']*'|[^\s>]+))?/g, '')
    .replace(/\s*\/?>$/, (end) => ` integrity="${integrityOf(urlAttr)}" crossorigin="anonymous"${end.trim()}`);
  return html
    .replace(/<script\b[^>]*\ssrc="([^"]+)"[^>]*>/g, (m, url) => tag(m, url))
    .replace(/<link\b[^>]*>/g, (m) => {
      if (!/\brel="(stylesheet|modulepreload)"/.test(m)) return m;
      const url = /\shref="([^"]+)"/.exec(m);
      return url ? tag(m, url[1]) : m;
    });
}

// Every script / stylesheet / modulepreload tag must carry integrity + crossorigin, else the build fails.
export function assertAllHaveIntegrity(html) {
  const tags = html.match(/<(script|link)[^>]*>/g) || [];
  for (const t of tags) {
    const needs = /^<script[ >]/.test(t) ? / src=/.test(t) : /rel="(stylesheet|modulepreload)"/.test(t);
    if (needs && !(/ integrity="sha384-[A-Za-z0-9+/=]+"/.test(t) && / crossorigin="anonymous"/.test(t))) {
      throw new Error('no integrity on: ' + t);
    }
  }
  if (!tags.some((t) => /^<script[ >]/.test(t))) throw new Error("index.html has no script");
}

// Vite hashes the icon into assets/; the server serves <bundle>/favicon.ico from the folder root, unhashed.
function fixFavicon(dir) {
  const htmlFile = path.join(dir, 'index.html');
  const html = fs.readFileSync(htmlFile, 'utf8');
  const m = /<link rel="icon" href="(\/assets\/favicon-[^"]+\.ico)">/.exec(html);
  if (!m) throw new Error('favicon link not found in index.html');
  fs.copyFileSync(path.join(dir, m[1].slice(1)), path.join(dir, 'favicon.ico'));
  fs.rmSync(path.join(dir, m[1].slice(1)));
  fs.writeFileSync(htmlFile, html.replace(m[1], '/favicon.ico'));
}

function writeZip(files, dir, folderName, zipFile) {
  const PizZip = require('pizzip');
  const zip = new PizZip();
  const date = new Date(Date.UTC(2020, 0, 1)); // fixed, so the same build gives the same zip
  for (const f of files) zip.file(`${folderName}/${f}`, fs.readFileSync(path.join(dir, f)), { date });
  fs.writeFileSync(zipFile, zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' }));
}

export async function buildWeb() {
  const { build } = await import('vite');
  const { REPORT_API } = await import(pathToFileURL(path.join(root, 'electron', 'reportQueries.mjs')).href);
  const version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
  const outRoot = path.join(root, 'dist-web');
  const dir = path.join(outRoot, String(REPORT_API));

  fs.rmSync(outRoot, { recursive: true, force: true });
  await build({ configFile: path.join(root, 'web', 'vite.config.mjs'), logLevel: 'warn' });
  fixFavicon(dir);
  fs.copyFileSync(path.join(root, 'web', 'updating.html'), path.join(dir, 'updating.html'));
  const indexFile = path.join(dir, 'index.html');
  const withSri = addIntegrity(fs.readFileSync(indexFile, 'utf8'), dir);
  assertAllHaveIntegrity(withSri);
  fs.writeFileSync(indexFile, withSri);

  const files = listFiles(dir);
  const hashes = Object.fromEntries(files.map((f) => [f, sha(fs.readFileSync(path.join(dir, f)), 'sha256', 'hex')]));
  const hashFile = path.join(outRoot, `web-reports-${version}.sha256.json`);
  const zipFile = path.join(outRoot, `web-reports-${version}.zip`);
  fs.writeFileSync(hashFile, JSON.stringify(hashes, null, 2) + '\n');
  writeZip(files, dir, String(REPORT_API), zipFile);
  return { dir, hashFile, zipFile, files, reportApi: REPORT_API, version };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildWeb().then((r) => {
    console.log(`web bundle ${r.reportApi}: ${r.files.length} files -> ${r.dir}`);
    console.log(`zip: ${r.zipFile}\nhashes: ${r.hashFile}`);
  }).catch((err) => { console.error(err); process.exit(1); });
}
