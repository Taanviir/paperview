const { contextBridge, ipcRenderer, webUtils, webFrame } = require('electron');

const call = (ch) => (...args) => ipcRenderer.invoke(ch, ...args);

contextBridge.exposeInMainWorld('api', {
  initialFile: call('initial-file'),
  openDialog: call('open-dialog'),
  openFolderDialog: call('open-folder-dialog'),
  readFile: call('read-file'),
  listDocs: call('list-docs'),
  saveDialog: call('save-dialog'),
  writeFile: call('write-file'),
  printPdf: call('print-pdf'),
  loadSignature: call('load-signature'),
  storeSignature: call('store-signature'),
  pathForFile: (file) => webUtils.getPathForFile(file),
  clearCache: () => webFrame.clearCache(),
  hideWindow: call('hide-window'),
  onOpenPath: (fn) => ipcRenderer.on('open-path', (_e, p) => fn(p)),
  onCloseRequest: (fn) => ipcRenderer.on('close-request', () => fn()),
});
