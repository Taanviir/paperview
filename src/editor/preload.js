const { contextBridge, ipcRenderer, webUtils } = require('electron');

const call = (ch) => (...args) => ipcRenderer.invoke(ch, ...args);

contextBridge.exposeInMainWorld('api', {
  linux: process.platform === 'linux',
  save: call('editor-save'),
  dirty: call('editor-dirty'),
  backup: call('editor-backup'),
  text: call('editor-text'),
  scroll: call('editor-scroll'),
  key: call('editor-key'),
  dropped: (file) => { const p = webUtils.getPathForFile(file); if (p) ipcRenderer.invoke('editor-dropped', p); },
  // fn(what, args): its result goes back as the answer.
  onAsk: (fn) => ipcRenderer.on('editor-ask', async (_e, id, what, args) => {
    const answer = await Promise.resolve().then(() => fn(what, args)).catch((err) => { console.error(err); return null; });
    ipcRenderer.invoke('editor-answer', id, answer ?? null);
  }),
});
