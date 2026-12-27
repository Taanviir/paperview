// Runs the Linux checks in the apps that build:linux just made: pnpm test:linux
//
// They cover what differs from Windows; test/ui has the rest. Each app runs without a screen,
// with a home folder of its own, and is told what to do through Chromium's and Node's debugging ports.
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { makeFixtures } from '../ui/fixtures.mjs';

const dist = path.join(import.meta.dirname, '..', '..', 'dist-linux');
const apps = [path.join(dist, 'linux-unpacked', 'paperview'), path.join(dist, 'Paperview-x86_64.AppImage')];
if (!apps.every(fs.existsSync)) {
  console.error('Run pnpm build:linux first: these checks run the apps it makes.');
  process.exit(1);
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const q = JSON.stringify;

// One page of the app, by a part of its address.
async function pageAt(port, part) {
  let found;
  for (let n = 0; !found && n < 100; n++) {
    found = (await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json(), () => [])).find((t) => t.url.includes(part));
    if (!found) await wait(100);
  }
  assert(found, `there is no page ${part}`);
  const socket = new WebSocket(found.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  const answers = new Map(), errors = [];
  let last = 0;
  socket.onmessage = ({ data }) => {
    const { id, method, params, result } = JSON.parse(data);
    if (id) answers.get(id)?.(result);
    else if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description || params.exceptionDetails.text);
  };
  const send = (method, params = {}) => new Promise((resolve) => { answers.set(++last, resolve); socket.send(q({ id: last, method, params })); });
  await send('Runtime.enable');
  const page = {
    errors, send, leave: () => socket.close(),
    async js(expression) {
      const { result, exceptionDetails: wrong } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
      if (wrong) throw new Error(`${expression}: ${wrong.exception?.description || wrong.text}`);
      return result.value;
    },
    async until(expression, what = expression) {
      for (const end = Date.now() + 10000; Date.now() < end; await wait(50)) if (await page.js(expression).catch(() => false)) return;
      throw new Error(`waited for ${what}`);
    },
    // After a click on an empty part of the bar, as some things take one.
    async pressed(expression) {
      for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: 235, y: 6, button: 'left', clickCount: 1 });
      return page.js(expression);
    },
  };
  return page;
}

async function check(program) {
  const name = path.basename(program);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'paperview-linux-'));
  const home = path.join(dir, 'home'), docs = path.join(home, 'Documents'), settings = path.join(dir, 'config', 'Paperview');
  fs.mkdirSync(docs, { recursive: true });
  await makeFixtures(docs);
  fs.writeFileSync(path.join(docs, 'more', 'linked.md'), '![p](../picture.png)\n');
  const env = { ...process.env, HOME: home, XDG_CONFIG_HOME: path.join(dir, 'config'), XDG_DATA_HOME: path.join(dir, 'data'), XDG_CACHE_HOME: path.join(dir, 'cache') };
  env.APPIMAGE = program;  // as an AppImage has it, so the unpacked app looks for updates too
  // Nothing of the desktop in use.
  for (const k of ['DISPLAY', 'WAYLAND_DISPLAY', 'XDG_RUNTIME_DIR', 'DBUS_SESSION_BUS_ADDRESS']) delete env[k];

  let app, main, port, inside, said;
  const running = () => app && app.exitCode === null && app.signalCode === null;
  async function stop() {
    if (!running()) return;
    process.kill(-app.pid, 'SIGKILL');
    await new Promise((r) => app.once('exit', r));
  }
  async function start(...args) {
    await stop();  // one that didn't quit would take this one's file
    said = '';
    port = null;
    app = spawn(program, ['--ozone-platform=headless', '--remote-debugging-port=0', '--inspect=0', ...args], { env, detached: true });
    for (const s of [app.stdout, app.stderr]) s.on('data', (d) => (said += d));
    app.on('error', (e) => (said += e.message));
    const portOf = (re) => re.exec(said)?.[1];
    for (let n = 0; n < 200 && running() && !port; n++) { port = portOf(/127\.0\.0\.1:(\d+)\/devtools/); await wait(100); }
    assert(port && running(), `it did not start: ${said}`);
    main = await pageAt(port, 'renderer/index.html');
    await main.until("document.readyState === 'complete'");
    inside = await pageAt(portOf(/Debugger listening on ws:\/\/127\.0\.0\.1:(\d+)/), '');
  }
  // Through Electron, as keys from the debugging port skip what the app does with them.
  async function quit() {
    await inside.js("process.mainModule.require('electron').BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('renderer/index.html')).webContents.sendInputEvent({ type: 'keyDown', keyCode: 'q', modifiers: ['control'] })");
    inside.leave();  // Node waits for it before it ends
    for (let n = 0; n < 100 && running(); n++) await wait(100);
    assert.equal(app.exitCode, 0, `it is still open, or crashed: ${app.signalCode}`);
  }
  const opened = (p) => main.until(`state.path === ${q(p)} && (docEl.children.length > 0 || editActive())`, `${path.basename(p)} to open`);
  const open = async (p) => { await main.js(`openPath(${q(p)})`); await opened(p); };

  const cases = {
    'the first start asks only what works on Linux': async () => {
      await start();
      await main.until("!$('setup').hidden");
      assert.equal(await main.js('setup.steps.map((s) => s.dataset.step).join()'), 'folders,look,updates');
      for (let n = 0; n < 2; n++) await main.pressed("$('setup-next').click()");
      await main.pressed("document.querySelector('#setup-updates [data-updates=no]').click()");
      await main.until("!$('setup-next').disabled");
      await main.pressed("$('setup-next').click()");
      await main.until("$('setup').hidden");
      assert(!(await main.js("$('cards-path').textContent.includes('/')")), 'no / with nothing open');
      assert(await main.js("getComputedStyle(document.body).fontFamily.startsWith('system-ui')"), 'in the font of the desktop');
    },
    'Ctrl+Q closes it': quit,
    'a file opens by its address, as file managers give it': async () => {
      const file = path.join(docs, 'read mé.md');
      fs.copyFileSync(path.join(docs, 'readme.md'), file);
      await start(new URL('file://' + file).href);
      await opened(file);
    },
    'each kind of file opens': async () => {
      for (const f of ['picture.png', 'notes.txt', 'people.csv', 'book.xlsx', 'styled.xlsx', 'report.docx', 'paper.pdf', 'deck.pptx', 'page.html']) await open(path.join(docs, f));
    },
    'a picture beside a Markdown file shows in it': async () => {
      await open(path.join(docs, 'more', 'linked.md'));
      await main.until("docEl.querySelector('img')?.naturalWidth > 0");
    },
    'folders are listed, up to /': async () => {
      await main.js(`openFolder(${q(docs)})`);
      await main.until("tree.rows.some((r) => r.folder && r.key === 'more')", 'the folder in the list');
      await main.js(`showFolder(${q(path.join(docs, 'more'))})`);
      for (let dir = docs; ; dir = path.dirname(dir)) {
        await main.pressed('goUp()');
        await main.until(`cards.dir === ${q(dir)}`, dir);
        if (dir === '/') break;
      }
      await main.until("cards.items.some((i) => i.folder && i.path === '/home')", 'what is in /');
      assert.equal(await main.js("$('cards-path').textContent"), '/');
      assert.match(await main.pressed("goUp(), $('toast').textContent"), /^This is the top/);
    },
    'files are moved, renamed and put in the Trash': async () => {
      const to = path.join(docs, 'more'), file = path.join(to, 'draft: "new"?.txt');
      await main.pressed(`window.api.moveFiles([${q(path.join(docs, 'notes.txt'))}], ${q(to)})`);
      await main.pressed(`window.api.renameFile(${q(path.join(to, 'notes.txt'))}, ${q(path.basename(file))})`);
      assert(fs.existsSync(file), 'a name Windows would not take');
      const [gone] = await main.pressed(`window.api.deleteFiles([${q(file)}])`);
      assert(gone.bin && !fs.existsSync(file), q(gone));
    },
    'a file from a zip is for this user only, and goes when Paperview closes': async () => {
      await main.js(`openPath(${q(path.join(docs, '..', 'holders', 'pack.zip'))})`);
      await main.until("document.querySelectorAll('.pv-zip li').length === 3", 'what is in it');
      await main.pressed("[...document.querySelectorAll('.pv-zip li button')].find((b) => b.children[1].textContent === 'notes.txt').click()");
      await main.until("docEl.innerText.includes('Inside the zip')");
      const copies = path.dirname(path.dirname(await main.js('state.path')));
      assert.equal(copies, path.join(settings, 'Paperview files'));
      assert.equal(fs.statSync(copies).mode & 0o077, 0, 'nobody else can read it');
    },
    'what only works on Windows is left out': async () => {
      await main.js('showSettings()');
      await main.until("$('set-history').offsetParent", 'the settings');
      assert(await main.js("['set-look', 'set-agents'].every((id) => !$(id).offsetParent)"));
      await main.js("$('settings-dialog').close()");
    },
    'a new version is found, and left to the user to get': async () => {
      const asked = [];
      const server = http.createServer((req, res) => {
        asked.push(req.url.split('?')[0]);
        res.end('version: 99.0.0\nfiles:\n  - url: Paperview.AppImage\n    sha512: none\npath: Paperview.AppImage\nsha512: none\n');
      });
      await new Promise((r) => server.listen(0, '127.0.0.1', r));
      try {
        await inside.js(`process.mainModule.require('electron-updater').autoUpdater.setFeedURL({ provider: 'generic', url: 'http://127.0.0.1:${server.address().port}' })`);
        await main.js('window.api.checkUpdate()');
        await main.until("update.state === 'out' && $('about-do').textContent === 'Download page'", 'the new version');
        await wait(500);
        assert.deepEqual(asked, ['/latest-linux.yml'], 'nothing is downloaded');
      } finally { server.close(); }
    },
    'the Open panel takes Linux paths': async () => {
      await main.js("window.api.showPicker('', 'open', 1)");
      const panel = await pageAt(port, 'picker/index.html');
      await panel.until("$('picker').open");
      await panel.js(`setPath(${q(path.join(docs, 'report'))})`);
      await panel.until("panel.choices[0]?.label === 'report.docx'", 'the file');
      assert.equal(await panel.js("nameOf('/')"), '/');
      await panel.js('choose()');
      await opened(path.join(docs, 'report.docx'));
      assert.deepEqual(panel.errors, []);
    },
    'a second start hands its file to the first': async () => {
      spawn(program, ['--ozone-platform=headless', path.join(docs, 'paper.pdf')], { env, stdio: 'ignore' });
      await opened(path.join(docs, 'paper.pdf'));
    },
    'a missing font gets one that is here': async () => {
      const { names, missing } = await main.js(`(async () => {
        const names = ['Calibri', 'Cambria', 'Consolas', 'Georgia', 'Arial', 'Zapfino'].filter((n) => !isHere(n) && standInFor(n) !== 'sans-serif');
        await useFonts(names);
        return { names, missing: names.filter((n) => ![...document.fonts].some((f) => f.family === n && f.status === 'loaded')) };
      })()`);
      assert(names.includes('Zapfino'), 'nothing here to stand in for a font');
      assert.deepEqual(missing, []);
    },
    'nothing went wrong meanwhile, and nothing is left': async () => {
      assert.deepEqual(main.errors, []);
      await quit();
      assert(!fs.existsSync(path.join(settings, 'Paperview files')));
      const log = path.join(settings, 'logs', 'problems.log');
      assert(!fs.existsSync(log), fs.existsSync(log) && fs.readFileSync(log, 'utf8'));
    },
  };

  let failed = 0;
  for (const [what, run] of Object.entries(cases)) {
    try {
      await run();
      console.log(`ok - ${name}: ${what}`);
    } catch (e) {
      failed++;
      console.log(`not ok - ${name}: ${what}\n    ${e.message}`);
      const picture = running() && await Promise.race([main?.send('Page.captureScreenshot'), wait(3000)]);
      if (picture?.data) fs.writeFileSync(path.join(dir, `failed ${failed}.png`), Buffer.from(picture.data, 'base64'));
      if (!running()) break;
    }
  }
  await stop();
  if (failed) console.log(`Pictures of the window when each failed: ${dir}`);
  else fs.rmSync(dir, { recursive: true, force: true });
  return failed;
}

const failed = (await Promise.all(apps.map(check))).reduce((a, b) => a + b);
console.log(failed ? `${failed} failed` : 'ok - all Linux checks passed');
process.exit(failed ? 1 : 0);
