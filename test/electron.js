// Stands in for Electron, so that the main process's own scripts run in plain Node. What a test has no part
// in does nothing. ask(channel, sender, ...args) is a page's request; windows are those made, views are the
// pages laid over the window, each passed to views.made, and sessions those made by name.
const { EventEmitter } = require('events');
const Module = require('module');

const filled = (own) => new Proxy(own, { get: (t, k) => (k in t || k === 'then' || typeof k === 'symbol' ? t[k] : (t[k] = nothing())) });
const nothing = () => filled(function () { return nothing(); });

class Contents extends EventEmitter {
  constructor() { super(); this.sent = []; this.session = null; this.closed = false; this.ipc = { handleOnce: (_channel, fn) => (this.ready = fn) }; return filled(this); }
  send(...args) { this.sent.push(args); this.emit('sent', ...args); }
  close() { this.closed = true; }
  isDestroyed() { return this.closed; }
  isFocused() { return false; }
}

const windows = [], views = [], handlers = new Map(), sessions = new Map();
class Window extends EventEmitter {
  constructor() { super(); this.webContents = new Contents(); const it = filled(this); windows.push(it); return it; }
  loadFile() { this.webContents.ready?.(); return Promise.resolve(); }
  getContentBounds() { return { width: 800, height: 600 }; }
  destroy() { this.emit('closed'); }
  close() {
    const e = { prevented: false, preventDefault() { this.prevented = true; } };
    this.emit('close', e);
    if (!e.prevented) this.emit('closed');
  }
}
class View {
  constructor() { this.webContents = new Contents(); const it = filled(this); views.push(it); views.made?.(it); return it; }
  setVisible(on) { this.visible = on; }
}

const electron = filled({
  app: filled(Object.assign(new EventEmitter(), { userData: '', isPackaged: false, getPath: () => electron.app.userData, getVersion: () => '1.0.0', getName: () => 'Paperview', whenReady: async () => {}, requestSingleInstanceLock: () => true })),
  dialog: { answer: 0, asked: [], saveTo: null, async showSaveDialog() { return { canceled: !this.saveTo, filePath: this.saveTo }; }, async showMessageBox(_w, o) { this.asked.push(o.message); return { response: this.answer }; } },
  ipcMain: filled({ handle: (channel, fn) => handlers.set(channel, fn) }),
  session: filled({
    fromPartition(name) {
      if (!sessions.has(name)) sessions.set(name, filled({ protocol: { handle(_scheme, fn) { this.answer = fn; } }, webRequest: { onBeforeRequest(_filter, fn) { this.answer = fn; } } }));
      return sessions.get(name);
    },
  }),
  BrowserWindow: Window, WebContentsView: View,
});
const load = Module._load;
Module._load = (name, ...rest) => (name === 'electron' ? electron : load(name, ...rest));
const ask = async (channel, sender, ...args) => handlers.get(channel)({ sender }, ...args);

// For the whole app with one window. data: the folder for all it keeps. ask: what its page asks for. sent: what it was told.
function standIn(data) {
  const win = new Window(), { webContents } = win;
  electron.app.userData = data;
  electron.BrowserWindow = function () { return win; };
  return { app: electron.app, win, sent: webContents.sent, ask: (channel, ...args) => ask(channel, webContents, ...args), press: () => webContents.emit('before-input-event', {}, { type: 'keyDown' }) };
}

module.exports = { electron, Window, windows, views, sessions, ask, standIn };
