// Updates from GitHub releases. An installed copy downloads a new version in the background,
// only the parts that changed, and installs it when Paperview closes or the user restarts
// it from the banner. A copy run from the zip can't update itself, so it only says a new
// version is out.
const { app, ipcMain } = require('electron');
const { existsSync } = require('fs');
const path = require('path');

function setupUpdates(send) {
  if (!app.isPackaged) return;
  const { autoUpdater } = require('electron-updater');
  const installed = existsSync(path.join(path.dirname(process.execPath), `Uninstall ${app.getName()}.exe`));
  autoUpdater.autoDownload = installed;
  autoUpdater.autoInstallOnAppQuit = installed;
  autoUpdater.logger = null;
  autoUpdater.on('update-available', (info) => installed || send({ version: info.version, ready: false }));
  autoUpdater.on('update-downloaded', (info) => send({ version: info.version, ready: true }));
  autoUpdater.on('error', () => {});  // offline, or GitHub unreachable: try again later
  const check = () => autoUpdater.checkForUpdates().catch(() => {});
  setTimeout(check, 8000);
  setInterval(check, 6 * 3600e3);
  ipcMain.handle('install-update', () => installed && autoUpdater.quitAndInstall(true, true));
}

module.exports = { setupUpdates };
