const { contextBridge, ipcRenderer } = require('electron');

const call = (ch) => (...args) => ipcRenderer.invoke(ch, ...args);

contextBridge.exposeInMainWorld('api', {
  linux: process.platform === 'linux',
  places: call('picker-places'),
  wslHome: call('picker-wsl-home'),
  folders: call('picker-folders'),
  onFoldersChanged: (fn) => ipcRenderer.on('picker-folders-changed', () => fn()),
  list: call('picker-list'),
  pick: call('picker-pick'),
  save: call('picker-save'),
  browse: call('picker-browse'),
  close: call('picker-close'),
  onShow: (fn) => ipcRenderer.on('picker-show', (_e, ...shown) => fn(...shown)),
});
