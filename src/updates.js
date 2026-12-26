// Updates from GitHub releases, when the user asks, or by itself if they switched that on. An
// installed copy downloads a new version in the background,
// only the parts that changed, and installs it when Paperview closes or the user restarts
// it, with a small progress window then. A copy run from the zip can't update itself, so it only says a new version is out.
const { app, ipcMain } = require('electron');
const { existsSync, rmSync, writeFileSync } = require('fs');
const path = require('path');

const installed = () => existsSync(path.join(path.dirname(process.execPath), `Uninstall ${app.getName()}.exe`));

// electron-updater gives each copy a number of its own, for releases that go to some people first.
// Paperview has none of those, so nothing is sent, and none is made.
function withoutId(updater) {
  const finish = updater.computeFinalHeaders.bind(updater);
  updater.stagingUserIdPromise = { value: Promise.resolve('') };
  updater.computeFinalHeaders = (headers) => { const { 'x-user-staging-id': _id, ...rest } = finish(headers); return rest; };
}

// send: tells the page how it stands: { state, version, percent }, where state is unknown, checking,
// current, downloading, ready, out (a new one the user has to fetch) or failed.
// ready: whether it's fine to restart, once the user has said what to do with unsaved changes.
// pressed(): whether the user just clicked or pressed a key.
function setupUpdates(send, ready, pressed) {
  let now = { state: 'unknown' };
  const tell = (state, more = {}) => send((now = { state, ...more }));
  ipcMain.handle('update-state', () => now);
  // It looks by itself once the user switches that on, which this file says. The button in About always looks.
  const onPath = path.join(app.getPath('userData'), 'updates-on'), byItself = () => existsSync(onPath);
  let look = () => {};
  ipcMain.handle('updates-by-itself', byItself);
  ipcMain.handle('updates-switch', (_e, on) => {
    if (!pressed()) return byItself();
    if (on === true) writeFileSync(onPath, '');
    else rmSync(onPath, { force: true });
    look();
    return byItself();
  });
  // The Linux build isn't among the releases, so there's nothing for it to find there.
  if (!app.isPackaged || process.platform !== 'win32') return void ipcMain.handle('check-update', () => tell('failed'));
  const { autoUpdater } = require('electron-updater');
  withoutId(autoUpdater);
  rmSync(path.join(app.getPath('userData'), '.updaterId'), { force: true });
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
  look = () => { if (byItself()) check(); };
  setTimeout(look, 8000);
  setInterval(look, 6 * 3600e3);
  ipcMain.handle('check-update', () => void check());
  ipcMain.handle('install-update', async () => {
    if (!canInstall || !(await ready())) return false;
    autoUpdater.quitAndInstall();
    return true;
  });
}

module.exports = { setupUpdates, installed, withoutId };
