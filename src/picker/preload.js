const { contextBridge, ipcRenderer } = require('electron');

const call = (ch) => (...args) => ipcRenderer.invoke(ch, ...args);

contextBridge.exposeInMainWorld('api', {
  places: call('picker-places'),
  wslHome: call('picker-wsl-home'),
  list: call('picker-list'),
  pick: call('picker-pick'),
  browse: call('picker-browse'),
  close: call('picker-close'),
  onShow: (fn) => ipcRenderer.on('picker-show', (_e, start, mode, twins) => fn(start, mode, twins)),
});
