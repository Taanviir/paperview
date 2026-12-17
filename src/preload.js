const { contextBridge, ipcRenderer, webUtils, webFrame } = require('electron');

const call = (ch) => (...args) => ipcRenderer.invoke(ch, ...args);

contextBridge.exposeInMainWorld('api', {
  initialFile: call('initial-file'),
  openDialog: call('open-dialog'),
  openFolderDialog: call('open-folder-dialog'),
  readFile: call('read-file'),
  readPreview: call('read-preview'),
  listDocs: call('list-docs'),
  listDirs: call('list-dirs'),
  wslDistros: call('wsl-distros'),
  wslHome: call('wsl-home'),
  saveDialog: call('save-dialog'),
  writeFile: call('write-file'),
  printPdf: call('print-pdf'),
  openInBrowser: call('open-in-browser'),
  loadSignature: call('load-signature'),
  storeSignature: call('store-signature'),
  pathForFile: (file) => webUtils.getPathForFile(file),
  clearCache: () => webFrame.clearCache(),
  onOpenPath: (fn) => ipcRenderer.on('open-path', (_e, p) => fn(p)),
  watchFile: call('watch-file'),
  onFileChanged: (fn) => ipcRenderer.on('file-changed', (_e, p, gone) => fn(p, gone)),
});
