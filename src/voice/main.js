// Read aloud's side of the main process: downloading the voice and handing its files over.
const { app, ipcMain, session } = require('electron');
const fs = require('fs/promises');
const path = require('path');
const voice = require('./files.js');

const dir = () => path.join(app.getPath('userData'), 'voice');
const ENGINE = path.join(__dirname, '..', '..', 'node_modules', 'onnxruntime-web', 'dist', 'ort-wasm-simd-threaded.wasm');
let stop = null;

// A connection of its own: the page's is shut to the internet.
function fetchVoice(url, options) {
  const line = session.fromPartition('voice');
  line.setUserAgent('Mozilla/5.0');
  return line.fetch(url, { ...options, credentials: 'omit' });
}

ipcMain.handle('voice-size', () => (voice.missing(dir()).length ? voice.SIZE : 0));
ipcMain.handle('voice-part', (_e, name) => (name === 'engine' ? fs.readFile(ENGINE) : voice.read(dir(), name)));
ipcMain.handle('voice-stop', () => stop?.abort());
// What went wrong, or null.
ipcMain.handle('voice-get', async (e) => {
  stop?.abort();
  const mine = (stop = new AbortController());
  let shown = 0;
  try {
    await voice.download(dir(), {
      fetch: fetchVoice,
      signal: mine.signal,
      onProgress: (part) => {
        if (part - shown < 0.005 || e.sender.isDestroyed()) return;
        e.sender.send('voice-progress', (shown = part));
      },
    });
    return null;
  } catch (err) {
    return mine.signal.aborted ? 'stopped' : err.message;
  }
});
