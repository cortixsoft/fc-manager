// Automatic updates from the GitHub Releases of cortixsoft/fc-manager
// (set in package.json → build.publish). Older installs still have arzakanyanprojects/footballclubmanager
// baked in and reach the new repo through GitHub's redirect — never create a repo with the old name again. Updates are mandatory, but don't interrupt the work: a new
// version downloads in the background, then the app warns that it restarts in 3 minutes (status.installAt)
// so the user can finish and save what they are doing — or press «Update now». At 0 it installs by itself.
// Each try is noted on disk first. Still on the old version after a restart means it was not installed (nobody approved
// Windows' admin question, see build/installer.nsh): then it tries by itself only once a day (status.notInstalled).
const { app } = require('electron');
const { readJsonSafe, writeJsonSafe } = require('./safeFile');

let autoUpdater = null;
let status = { state: 'idle', current: null };
let notify = () => {};
let onReady = () => {};
let autoInstall = () => install();
let installTimer = null;
let tryFile = null; // { version, at } of the last try
let warn = () => {};

const CHECK_EVERY = 30 * 60 * 1000; // 30 minutes
const INSTALL_DELAY = 3 * 60 * 1000; // the warning before the automatic restart
const TRY_AGAIN = 24 * 60 * 60 * 1000; // after a try that did not install

// The new version is downloaded: install it by itself, unless the same version was tried less than a day ago.
function ready(version) {
  clearTimeout(installTimer);
  const last = tryFile ? readJsonSafe(tryFile).data : null;
  const wait = last?.version === version ? Math.min(TRY_AGAIN, Number(last.at) + TRY_AGAIN - Date.now()) : 0;
  if (!(wait > 0)) return countdown(version);
  set({ state: 'ready', version, installAt: null, notInstalled: true });
  installTimer = setTimeout(() => countdown(version), wait);
  onReady(status);
}

// Install after INSTALL_DELAY.
function countdown(version) {
  const installAt = Date.now() + INSTALL_DELAY;
  set({ state: 'ready', version, installAt, notInstalled: false });
  installTimer = setTimeout(() => autoInstall(), INSTALL_DELAY);
  onReady(status);
}

function set(next) {
  status = { ...status, ...next, current: app.getVersion() };
  notify(status);
}

// onStatus(status): every change. opts.onReady(status): the download finished and the countdown started (or status.notInstalled: no countdown).
// opts.tryFile: where the last try is kept. opts.warn(text): the log.
// opts.install(): what runs when the countdown ends (the app's own quit-and-install).
function setup(onStatus, opts = {}) {
  notify = onStatus;
  if (opts.onReady) onReady = opts.onReady;
  if (opts.install) autoInstall = opts.install;
  if (opts.tryFile) tryFile = opts.tryFile;
  if (opts.warn) warn = opts.warn;
  status.current = app.getVersion();
  if (!app.isPackaged) {
    status.state = 'dev';
    // Testing (FC_FAKE_UPDATE=1.2.3): pretend that version was found and downloads, to see the update screen.
    if (process.env.FC_FAKE_UPDATE) {
      setTimeout(() => {
        set({ state: 'downloading', version: process.env.FC_FAKE_UPDATE, percent: 0, required: true });
        const tick = setInterval(() => {
          const percent = Math.min(100, (status.percent || 0) + 20);
          if (percent < 100) set({ percent });
          else {
            clearInterval(tick);
            ready(process.env.FC_FAKE_UPDATE);
          }
        }, 1000);
      }, 3000);
    }
    return;
  }
  ({ autoUpdater } = require('electron-updater'));
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.logger = null;

  autoUpdater.on('checking-for-update', () => set({ state: 'checking', error: null }));
  autoUpdater.on('update-not-available', () => set({ state: 'none', checkedAt: new Date().toISOString() }));
  autoUpdater.on('update-available', (i) => set({ state: 'downloading', version: i.version, percent: 0, required: true, error: null }));
  autoUpdater.on('download-progress', (p) => set({ state: 'downloading', percent: Math.round(p.percent || 0) }));
  autoUpdater.on('update-downloaded', (i) => ready(i.version));
  autoUpdater.on('error', (err) => {
    const msg = String(err?.message || err);
    // No release published yet on GitHub: nothing to update to.
    if (/404|No published versions|Cannot find latest/i.test(msg)) set({ state: 'none', checkedAt: new Date().toISOString() });
    else set({ state: 'error', error: msg.split('\n')[0].slice(0, 200) });
  });

  setTimeout(check, 3 * 1000);
  setInterval(check, CHECK_EVERY);
}

function check() {
  if (!autoUpdater) return status;
  if (['checking', 'downloading', 'ready'].includes(status.state)) return status;
  if (status.required) set({ state: 'downloading', percent: 0, error: null }); // trying again after a failed download
  autoUpdater.checkForUpdates().catch(() => {}); // reported through the 'error' event
  return status;
}

function install() {
  if (!autoUpdater || status.state !== 'ready') return;
  try {
    if (tryFile) writeJsonSafe(tryFile, { version: status.version, at: Date.now() }, 0, { backup: false });
  } catch (err) {
    warn(`could not note the update try: ${err.message}`);
  }
  autoUpdater.quitAndInstall(true, true);
}

module.exports = { setup, check, install, getStatus: () => status };
