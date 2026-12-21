const { contextBridge, ipcRenderer, webUtils, webFrame } = require('electron');

const call = (ch) => (...args) => ipcRenderer.invoke(ch, ...args);

contextBridge.exposeInMainWorld('api', {
  initialFile: call('initial-file'),
  showPicker: call('show-picker'),
  getTheme: call('get-theme'),
  setTheme: call('set-theme'),
  readFile: call('read-file'),
  readAhead: call('read-ahead'),
  openAhead: call('open-ahead'),
  readPreview: call('read-preview'),
  listDocs: call('list-docs'),
  listFolder: call('list-folder'),
  openAbove: call('open-above'),
  isFolder: call('is-folder'),
  saveDialog: call('save-dialog'),
  writeFile: call('write-file'),
  printPdf: call('print-pdf'),
  openInBrowser: call('open-in-browser'),
  listSignatures: call('list-signatures'),
  addSignature: call('add-signature'),
  removeSignature: call('remove-signature'),
  showInFolder: call('show-in-folder'),
  openDefault: call('open-default'),
  copyPath: call('copy-path'),
  renameFile: call('rename-file'),
  moveFiles: call('move-files'),
  onMoveTo: (fn) => ipcRenderer.on('move-to', (_e, dir) => fn(dir)),
  startDrag: (files) => ipcRenderer.send('start-drag', files),
  fileInfo: call('file-info'),
  fileTimes: call('file-times'),
  searchText: call('search-text'),
  print: call('print'),
  onUpdate: (fn) => ipcRenderer.on('update', (_e, u) => fn(u)),
  installUpdate: call('install-update'),
  // A dropped file's path. Getting it here also lets the page read it: only a real file
  // the user dropped has a path.
  pathForFile: (file) => {
    const p = webUtils.getPathForFile(file);
    if (p) ipcRenderer.send('grant-dropped', p);
    return p;
  },
  clearCache: () => webFrame.clearCache(),
  editOpen: call('edit-open'),
  editShow: call('edit-show'),
  editBounds: call('edit-bounds'),
  editDo: call('edit-do'),
  editClose: call('edit-close'),
  editChanged: call('edit-changed'),
  onEditDirty: (fn) => ipcRenderer.on('edit-dirty', (_e, p, on) => fn(p, on)),
  onEditText: (fn) => ipcRenderer.on('edit-text', (_e, p, text) => fn(p, text)),
  onEditScroll: (fn) => ipcRenderer.on('edit-scroll', (_e, p, at) => fn(p, at)),
  onPickerClosed: (fn) => ipcRenderer.on('picker-closed', () => fn()),
  onEditKey: (fn) => ipcRenderer.on('edit-key', (_e, key) => fn(key)),
  onOpenPath: (fn) => ipcRenderer.on('open-path', (_e, p) => fn(p)),
  onComparePath: (fn) => ipcRenderer.on('compare-path', (_e, p) => fn(p)),
  watchFile: call('watch-file'),
  onFileChanged: (fn) => ipcRenderer.on('file-changed', (_e, p, gone) => fn(p, gone)),
});
