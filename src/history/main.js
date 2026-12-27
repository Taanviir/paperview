// History, main-process side: when versions are kept, and what the page can ask. It's off until
// the user switches it on, and switched off it's gone.
const { app, ipcMain } = require('electron');
const path = require('path');
const { documentsIn } = require('../documents.js');
const { kindOf } = require('../renderer/file-types.js');
const { keepHistory } = require('./store.js');

const EVERY = 10 * 60 * 1000;  // between looks at the pinned folders
let store = null, looked = 0;

const note = (p) => store.note(p);
const moved = (from, to) => store.moved(from, to);
const noteAs = (p, bytes, time) => store.noteAs(p, bytes, time);

// Looks for what changed in the pinned folders. Files new to history only get half the room, so
// that a folder full of them doesn't push out versions of others. Pictures wait until they're opened.
async function look(folders) {
  if (!store.isOn() || Date.now() - looked < EVERY) return;
  looked = Date.now();
  for (const dir of folders) {
    const files = await documentsIn(dir) || new Map();
    for (const [p] of [...files].sort((a, b) => b[1] - a[1])) {
      if (!store.isOn()) return;
      if (kindOf(p) !== 'image') await store.note(p, (size) => store.size() + size < store.most / 2);
    }
  }
  await store.tidy();
}

// mustAllow(path): throws for a file the page may not read. pressed(): whether the user just clicked or pressed a
// key. pinned(): the pinned folders. ask(options): asks in a window of Windows, where a page can't answer.
function setupHistory({ mustAllow, pressed, pinned, ask }) {
  store = keepHistory(path.join(app.getPath('userData'), 'history'));
  app.on('will-quit', () => store.flush());
  const forFile = (channel, fn, changes = false) => ipcMain.handle(channel, async (_e, p, ...args) => {
    await mustAllow(p);
    if (changes && !pressed()) throw new Error('Nothing was changed.');
    return fn(p, ...args);
  });
  ipcMain.handle('history-state', () => store.isOn());
  ipcMain.handle('history-switch', async (_e, on) => {
    if (!pressed()) return store.isOn();
    if (on !== true) {
      if (await ask({ buttons: ['Switch off', 'Cancel'], message: 'Switch off file history?', detail: 'This deletes the earlier versions Paperview kept. Your files stay as they are.' })) await store.stop();
    } else {
      await store.start();
      looked = 0;
      look(pinned());
    }
    return store.isOn();
  });
  forFile('history-list', (p) => store.versions(p));
  forFile('history-read', (p, id) => store.contentOf(p, id));
  forFile('history-restore', (p, id) => store.restore(p, id), true);
  forFile('history-forget', async (p) => {
    const sure = await ask({ buttons: ['Delete', 'Cancel'], message: `Delete the earlier versions of "${path.basename(p)}"?`, detail: 'The file stays as it is.' });
    if (sure) await store.forget(p);
    return sure;
  }, true);
}

module.exports = { setupHistory, note, moved, look, noteAs };
