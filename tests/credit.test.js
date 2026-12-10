// The CortixSoft credit (BL-12): sidebar footer, sign-in screen, update card. Renders the real component.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const SRC = path.join(__dirname, '..', 'src');
// Vite's own cache folder for this run: the default, node_modules/.vite, is shared by all worktrees, and a start from
// here would delete the cache of a dev server running in another one.
const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-vite-'));
let server;
test.before(async () => {
  const { createServer } = await import('vite');
  server = await createServer({ root: SRC, configFile: path.join(SRC, '..', 'vite.config.mjs'), logLevel: 'error', server: { middlewareMode: true, ws: false }, appType: 'custom', cacheDir });
});
test.after(() => server?.close());
process.on('exit', () => fs.rmSync(cacheDir, { recursive: true, force: true })); // at exit: Vite still writes after close()

async function render(lang, props) {
  const { createElement } = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const { Credit } = await server.ssrLoadModule('/components/Credit.jsx');
  const { I18nProvider } = await server.ssrLoadModule('/i18n.jsx');
  return renderToStaticMarkup(createElement(I18nProvider, { lang }, createElement(Credit, props)));
}
const text = (html) => html.replace(/<[^>]+>/g, '');

test('sidebar credit shows the app version and CortixSoft.com', async () => {
  assert.equal(text(await render('en', { version: '1.13.0' })), 'FC Manager 1.13.0 · by CortixSoft.com');
  assert.equal(text(await render('hy', { version: '1.13.0' })), 'FC Manager 1.13.0 · մշակող՝ CortixSoft.com');
});

test('sign-in credit (no version) says who developed the app', async () => {
  assert.equal(text(await render('en', {})), 'Developed by CortixSoft.com');
  assert.equal(text(await render('hy', {})), 'Մշակող՝ CortixSoft.com');
});

test('the credit link opens the website outside the app window', async () => {
  assert.match(await render('en', {}), /<a [^>]*href="https:\/\/www\.cortixsoft\.com\/"[^>]*target="_blank"/);
});

test('the update card text names CortixSoft in both languages', async () => {
  const { dictionaries } = await import(pathToFileURL(path.join(SRC, '..', 'electron', 'locales.mjs')).href);
  for (const lang of ['en', 'hy']) assert.match(dictionaries[lang]['update.from'] || '', /CortixSoft/, lang);
});
