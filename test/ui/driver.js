// Runs inside Electron: starts Paperview as usual, then uses its window with real clicks and
// keys, and writes what happened to report.txt. See run.mjs.
const { app, BrowserWindow, dialog, webContents } = require('electron');
const fs = require('fs');
const path = require('path');

// What goes wrong is for the report. Electron would show it in a box on the screen in use.
let config = null;
const report = (line) => config && fs.appendFileSync(path.join(config.out, 'report.txt'), line + '\n');
const giveUp = (why) => { report('not ok - ' + why); process.exit(1); };
const fail = (e) => giveUp(e.stack);
process.on('uncaughtException', fail);
dialog.showErrorBox = (title, text) => giveUp(`${title}: ${text}`);
if (!app.commandLine.hasSwitch('ui-config')) process.exit(1);
config = JSON.parse(fs.readFileSync(app.commandLine.getSwitchValue('ui-config'), 'utf8'));
app.setPath('userData', config.userData);
// Copies of what's in zips go there, and an open Paperview keeps its own in the usual place.
fs.mkdirSync(path.join(config.out, 'temp'), { recursive: true });
app.setPath('temp', path.join(config.out, 'temp'));
// Quick look without its program, which would start with this PC's Windows and take its Space key.
process.env.PAPERVIEW_LOOK = 'alone';
// Never the agents that are on this PC.
process.env.PAPERVIEW_AGENTS = JSON.stringify(['claude', 'codex', 'pi'].map((agent) => ({ agent, dir: path.join(config.out, agent) })));
// The window sits off the screen, where Chromium would otherwise stop drawing it.
for (const s of ['mute-audio', 'disable-renderer-backgrounding', 'disable-backgrounding-occluded-windows']) app.commandLine.appendSwitch(s);

// It leaves the keyboard to the window in use: keys typed there would otherwise go to a test.
BrowserWindow.prototype.show = function () { this.shown = true; this.showInactive(); };

// The pages that show one file get their last script late, as on a busy PC. They have to wait for it.
app.whenReady().then(() => {
  const { session } = require('electron'), { fromPartition } = session;
  session.fromPartition = (name, ...more) => {
    const own = fromPartition.call(session, name, ...more);
    if (['quick-look', 'beside'].includes(name)) own.webRequest.onBeforeSendHeaders({ urls: ['file://*/*start.js'] }, (_d, done) => setTimeout(() => done({}), 300));
    return own;
  };
});

const errors = [];   // anything any page logged as an error during the test
const asked = [];    // questions Windows would have shown
let agree = false;   // whether the next one is agreed to, once
let saveTo = null;   // where the next copy is saved, or 'panel' to pick it there
let meanwhile = null;  // what happens while it's asked
const picker = require(path.join(config.app, 'src', 'picker', 'main.js')), { askSave } = picker;
picker.askSave = async (o) => { const filePath = saveTo; saveTo = null; if (filePath === 'panel') return askSave(o); await meanwhile?.(); meanwhile = null; if (!filePath) asked.push('where to save ' + o.defaultPath); return { canceled: !filePath, filePath }; };
dialog.showMessageBox = async (_w, o) => { if (agree) { agree = false; return { response: 0 }; } asked.push(o.message); return { response: o.cancelId ?? 0 }; };
dialog.showMessageBoxSync = (_w, o) => { asked.push(o.message); return o.cancelId ?? 0; };

app.on('web-contents-created', (_e, contents) => {
  // Turned on again once the window shows, it would slow down one that's off the screen, as this is.
  contents.setBackgroundThrottling = () => {};
  // As in main.js, not the one that only says the rest follows a frame later.
  contents.on('console-message', (e) => { if (e.level === 'error' && !/^ResizeObserver loop/.test(e.message)) errors.push(e.message); });
  contents.on('render-process-gone', (_e2, d) => errors.push('a page crashed: ' + d.reason));
});

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// One page: the main one, the editor, an HTML file, or the Open panel.
class Page {
  constructor(contents) { this.contents = contents; }

  send(method, params) {
    const d = this.contents.debugger;
    if (!d.isAttached()) {
      d.attach();
      // Keys go where they would if the window had the keyboard.
      d.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true });
    }
    return d.sendCommand(method, params);
  }

  js(code) { return this.contents.executeJavaScript(code, true); }

  // Right after a click, as some things take one: beside the name at the top left, which does nothing.
  async pressed(code) {
    for (const type of ['mousePressed', 'mouseReleased']) await this.send('Input.dispatchMouseEvent', { type, x: 235, y: 6, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 });
    return this.js(code);
  }

  // Waits until the expression is true, and returns it.
  async until(code, what = code) {
    const end = Date.now() + 10000;
    for (;;) {
      const value = await this.js(code);
      if (value) return value;
      if (Date.now() > end) throw new Error(`waited for ${what}`);
      await wait(30);
    }
  }

  // Clicks the middle of an element, given as a selector or an expression, as the mouse
  // would: it has to be in view with nothing over it.
  async click(target, modifiers = 0, count = 1, button = 'left') {
    const find = /^[#.[a-z]/i.test(target) && !/[()]/.test(target) ? `document.querySelector(${JSON.stringify(target)})` : target;
    const at = await this.until(`(() => {
      const el = ${find};
      const r = el?.getBoundingClientRect();
      if (!r?.width || el.disabled || (el.closest('.page-thumb') && document.getAnimations().some((a) => a.id === 'glide'))) return null;  // or it would have moved on by the time of the click
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      return el.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
    })()`, `${target} to be there to click`);
    const mouse = (type) => this.send('Input.dispatchMouseEvent', { type, ...at, modifiers, button, buttons: type === 'mousePressed' ? (button === 'left' ? 1 : 2) : 0, clickCount: count });
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...at });
    await mouse('mousePressed');
    await mouse('mouseReleased');
  }

  async drag(from, to) {
    const mouse = (type, at) => this.send('Input.dispatchMouseEvent', { type, ...at, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
    await mouse('mousePressed', from);
    await mouse('mouseMoved', to);
    await mouse('mouseReleased', to);
  }

  // Drops a file on an element, as Windows does at the end of a drag.
  async drop(file, target) {
    const at = await this.js(`(() => { const r = document.querySelector(${JSON.stringify(target)}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    for (const type of ['dragEnter', 'dragOver', 'drop']) {
      await this.send('Input.dispatchDragEvent', { type, ...at, data: { items: [], files: [file], dragOperationsMask: 19 } });
    }
  }

  type(text) { return this.send('Input.insertText', { text }); }

  // 'Ctrl+Shift+P', 'Enter', 'F1'
  async key(name) {
    const parts = name.split(/\+(?=.)/);
    const key = parts.pop();
    const modifiers = parts.reduce((n, m) => n | { Alt: 1, Ctrl: 2, Shift: 8 }[m], 0);
    const codes = { Enter: 13, Escape: 27, Tab: 9, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, PageUp: 33, PageDown: 34, '=': 187, '-': 189 };
    const code = codes[key] ?? (/^F\d+$/.test(key) ? 111 + Number(key.slice(1)) : key.toUpperCase().charCodeAt(0));
    const event = { modifiers, key: key.length === 1 && modifiers & 8 ? key.toUpperCase() : key, windowsVirtualKeyCode: code };
    await this.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...event });
    if (key === 'Enter') await this.send('Input.dispatchKeyEvent', { type: 'char', ...event, text: '\r' });
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', ...event });
  }
}

// The page whose address matches, once it's there.
async function pageAt(pattern) {
  for (let i = 0; i < 300; i++) {
    const found = webContents.getAllWebContents().find((c) => !c.isDestroyed() && pattern.test(c.getURL()) && !c.isLoading());
    if (found) return new Page(found);
    await wait(30);
  }
  throw new Error('no page at ' + pattern);
}

const inTime = (work, ms) => Promise.race([work, wait(ms).then(() => { throw new Error(`took over ${ms / 1000} seconds`); })]);

app.on('browser-window-created', (_e, win) => {
  win.setOpacity(0);
  win.setIgnoreMouseEvents(true);
});
app.once('browser-window-created', (_e, win) => {
  // Full screen puts it on the display in use, wherever it was. So there's nothing to see of it,
  // clicks go through it, and it never comes to the front.
  win.setFocusable(false);
  win.setPosition(-20000, 0);
  win.setSize(1200, 850);
  win.webContents.once('did-finish-load', async () => {
    let failed = 0, passed = 0;
    try {
      const main = new Page(win.webContents);
      // The question about what isn't saved would wait for someone to click. It's let go, unless a test says no, or 'save'.
      const answerQuestions = () => main.js("window.questions = []; window.answer = true; void (window.askSave = async (q) => { questions.push(q); return answer === true ? 'drop' : answer || null; })");
      await answerQuestions();
      const cases = require('./cases.js')({
        main, pageAt, wait, app: config.app, docs: config.docs, repo: config.repo, userData: config.userData,
        asked, answerQuestions, agreeOnce: () => { if (agree) throw new Error('the last yes was not used'); agree = true; },
        forgive: () => errors.splice(0),  // what a test broke on purpose
        saveInPanel: () => (saveTo = 'panel'),
        saveAs: (name, during = null) => { meanwhile = during; return (saveTo = path.join(config.docs, name)); },
      });
      for (const [name, run] of Object.entries(cases)) {
        if (config.only && !name.includes(config.only)) continue;
        errors.length = asked.length = 0;
        agree = false;
        saveTo = meanwhile = null;
        let running;
        await main.js('questions.length = 0; answer = true');
        try {
          await inTime(running = run(), 30000);
          asked.push(...await main.js('questions'));
          if (errors.length) throw new Error('logged:');
          if (asked.length) throw new Error('asked: ' + asked.join(' | '));
          if (agree) throw new Error('a yes was not used');
          passed++;
          report('ok - ' + name);
        } catch (e) {
          failed++;
          report(`not ok - ${name}\n    ${[e.message, ...errors].join('\n    ')}`);
          const shot = await inTime(win.webContents.capturePage(), 3000).catch(() => null);
          if (shot) fs.writeFileSync(path.join(config.out, `failed ${failed}.png`), shot.toPNG());
          await running.catch(() => {});  // out of time, it still clicks, and would in the next test
        }
      }
      report(failed || !passed ? `${failed} failed, ${passed} passed` : `ok - all ${passed} interface tests passed`);
    } catch (e) {
      report('not ok - ' + e.stack);
    }
    app.exit();
  });
});
setTimeout(() => { report('not ok - gave up after 4 minutes'); app.exit(1); }, 240000);

require(path.join(config.app, 'src', 'main.js'));
process.off('uncaughtException', fail);  // Paperview has its own from here
