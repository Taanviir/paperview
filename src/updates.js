// Updates from GitHub releases. An installed copy downloads a new version in the background,
// only the parts that changed, and installs it when Paperview closes or the user restarts
// it, with a small progress window then. A copy run from the zip can't update itself, so it only says a new version is out.
const { app, ipcMain } = require('electron');
const { existsSync } = require('fs');
const path = require('path');

const installed = () => existsSync(path.join(path.dirname(process.execPath), `Uninstall ${app.getName()}.exe`));

// send: tells the page how it stands: { state, version, percent }, where state is unknown, checking,
// current, downloading, ready, out (a new one the user has to fetch) or failed.
// ready: whether it's fine to restart, once the user has said what to do with unsaved changes.
function setupUpdates(send, ready) {
  let now = { state: 'unknown' };
  const tell = (state, more = {}) => send((now = { state, ...more }));
  ipcMain.handle('update-state', () => now);
  if (!app.isPackaged) return void ipcMain.handle('check-update', () => tell('failed'));
  const { autoUpdater } = require('electron-updater');
  const canInstall = installed();
  autoUpdater.autoDownload = canInstall;
  autoUpdater.autoInstallOnAppQuit = canInstall;
  autoUpdater.logger = null;
  autoUpdater.on('update-available', ({ version }) => (canInstall ? tell('downloading', { version, percent: 0 }) : tell('out', { version })));
  autoUpdater.on('update-not-available', () => tell('current'));
  autoUpdater.on('download-progress', ({ percent }) => tell('downloading', { version: now.version, percent: Math.round(percent) }));
  autoUpdater.on('update-downloaded', ({ version }) => tell('ready', { version }));
  autoUpdater.on('error', () => tell('failed'));  // offline, or GitHub unreachable: tried again later
  const check = () => {
    if (['checking', 'downloading', 'ready'].includes(now.state)) return;
    tell('checking');
    return autoUpdater.checkForUpdates().catch(() => tell('failed'));
  };
  setTimeout(check, 8000);
  setInterval(check, 6 * 3600e3);
  ipcMain.handle('check-update', () => void check());
  ipcMain.handle('install-update', async () => {
    if (!canInstall || !(await ready())) return false;
    autoUpdater.quitAndInstall();
    return true;
  });
}

module.exports = { setupUpdates, installed };
