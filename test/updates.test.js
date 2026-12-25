// Looking for a new version sends nothing that tells one copy from another. electron-updater
// asks a server made here, and a version of it that changes how would show.
const assert = require('assert');
const fs = require('fs');
const http = require('http');
const Module = require('module');
const os = require('os');
const path = require('path');

// Outside Electron there's none to load.
const load = Module._load;
Module._load = (name, ...rest) => (name === 'electron' ? { app: {}, ipcMain: {} } : load(name, ...rest));
const { NsisUpdater } = require('electron-updater/out/NsisUpdater.js');
const { HttpExecutor } = require('builder-util-runtime');
const { withoutId } = require('../src/updates.js');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'paperview-updates-')), asked = [];
  const server = http.createServer((q, r) => { asked.push(q.headers); r.end('version: 1.0.0\npath: a.exe\nsha512: x\nfiles:\n  - url: a.exe\n    sha512: x\n'); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const look = async (change) => {
    const feed = { provider: 'generic', url: `http://127.0.0.1:${server.address().port}` };
    const updater = new NsisUpdater(feed, { version: '1.0.0', name: 'paperview', isPackaged: true, userDataPath: dir, baseCachePath: dir, appUpdateConfigPath: '', whenReady: async () => {}, onQuit() {} });
    updater.httpExecutor = new (class extends HttpExecutor { createRequest(options, callback) { return http.request({ ...options, protocol: 'http:' }, callback); } })();
    updater.setFeedURL(feed);  // again, with that
    updater.logger = null;
    change(updater);
    await updater.checkForUpdates();
    return asked.at(-1);
  };
  try {
    assert((await look(() => {}))['x-user-staging-id'], 'left alone, it sends one');
    fs.rmSync(path.join(dir, '.updaterId'));
    const sent = await look(withoutId);
    assert.deepStrictEqual(Object.keys(sent).filter((h) => !['host', 'connection', 'user-agent', 'accept', 'cache-control'].includes(h)), []);
    assert(!fs.existsSync(path.join(dir, '.updaterId')), 'nor makes one');
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log('ok - looking for a new version says nothing about who looks');
})().catch((e) => { console.error(e); process.exit(1); });
