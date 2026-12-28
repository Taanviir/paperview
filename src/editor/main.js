// The text editor, main-process side. Like the Open panel it's a page of its own, laid over
// the part of the window that shows the file. Only this page can save over a file, and it
// never draws documents: a document that got code running in the main page could ask for a
// file to be edited, but not change it.
const { WebContentsView, app, ipcMain, dialog } = require('electron');
const { createHash } = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const { EDIT_LIMIT, looksBinary } = require('../renderer/file-types.js');
const { decode, encode, describe, NAMES } = require('./text-file.js');
const { Backups } = require('./backups.js');
const { writeWhole } = require('../safe-write.js');

let win = null;
let view = null;
let loaded = null;
let bounds = { x: 0, y: 0, width: 0, height: 0 };
// The files being edited: path -> { format, time, size, hash } as last read or written.
const files = new Map();
const dirty = new Set();

let backups = null;

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const plain = (e) => (['EACCES', 'EPERM', 'EROFS'].includes(e.code) ? `${process.platform === 'win32' ? 'Windows' : 'Linux'} doesn't allow changing this file. It may be read-only or in use.` : e.message);

const whyNot = (e) => (e.code === 'ENOENT' ? 'It\'s no longer there.' : plain(e));
const OUTSIDE = 'Paperview can only open files in folders you opened.';

async function read(p) {
  const st = await fs.stat(p);
  if (st.size > EDIT_LIMIT) throw new Error('Files over 2 MB can\'t be edited here.');
  const bytes = await fs.readFile(p);
  const r = !looksBinary(bytes) && decode(bytes);
  // Told apart by trying: if the text doesn't turn back into the same bytes, saving it would
  // change parts that weren't touched.
  if (!r || !encode(r.text, r.format)?.equals(bytes)) throw new Error('This file can\'t be edited without changing parts of it.');
  return { text: r.text, file: { format: r.format, time: st.mtimeMs, size: st.size, hash: hash(bytes) } };
}

// Asks the editor page to do something and waits for its answer.
const waiting = new Map();
let asked = 0;
function ask(what, ...args) {
  if (!view) return Promise.resolve(null);
  return new Promise((resolve) => {
    waiting.set(++asked, resolve);
    view.webContents.send('editor-ask', asked, what, args);
  });
}

// For each file one after another: half a save would look like another program's change.
const busy = new Map();
const inTurn = (job) => (p, ...args) => {
  const next = Promise.resolve(busy.get(p)).then(() => job(p, ...args));
  busy.set(p, next.catch(() => {}));
  return next;
};

// reaches: whether a path is inside the places the user opened. dropped: called with a file
// dropped on the editor.
function setupEditor({ reaches, dropped }) {
  backups = new Backups(path.join(app.getPath('userData'), 'unsaved'));
  const tell = (...args) => win?.webContents.send(...args);
  const fromPage = (channel, fn) => ipcMain.handle(channel, (e, ...args) => {
    if (e.sender !== win?.webContents) throw new Error('Only the main page can do this.');
    return fn(...args);
  });
  const fromEditor = (channel, fn) => ipcMain.handle(channel, (e, ...args) => {
    if (e.sender !== view?.webContents) throw new Error('Only the editor can do this.');
    return fn(...args);
  });

  // ---------- from the page that shows files ----------

  // Returns { problem } if something went wrong, else whether it has unsaved edits: { dirty }.
  // line: where it starts, for a file read from there.
  fromPage('edit-open', async (p, line) => {
    if (files.has(p)) return { dirty: dirty.has(p) };
    if (!(await reaches(p))) return { problem: OUTSIDE };
    try {
      const { text, file } = await read(p);
      await createView();
      files.set(p, file);
      await ask('open', p, text, describe(file.format), file.format.eol, Number(line) || 1);
      // Edits a crash left behind go back in, unsaved. If the file changed since, both show.
      const left = await backups.read(p);
      if (left && left.text !== text) await ask('restore', p, left.text, left.base === file.hash ? null : text);
      else if (left) backups.drop(p);
      return { dirty: dirty.has(p) };
    } catch (e) {
      return { problem: whyNot(e) };
    }
  });
  // The files with edits a crash left behind.
  fromPage('edit-unsaved', () => backups.list());
  // What becomes of those whose file can't be opened, which would otherwise come up at every start. Returns
  // what went wrong, if anything.
  fromPage('edit-left', async (p) => {
    const left = await backups.read(p);
    const why = left && (await reaches(p) ? await read(p).then(() => null, whyNot) : OUTSIDE);
    if (!why) return null;
    const name = path.basename(p);
    const { response } = await dialog.showMessageBox(win, {
      type: 'question', buttons: ['Save a copy…', 'Delete', 'Not now'], defaultId: 0, cancelId: 2, noLink: true,
      message: `"${name}" can't be opened, and has changes you didn't save.`, detail: `${why} Delete removes only your changes.`,
    });
    if (response === 2) return null;
    if (response === 0) {
      const { canceled, filePath } = await dialog.showSaveDialog(win, { defaultPath: p });
      if (canceled) return null;
      try {
        await writeWhole(filePath, (left.format && encode(left.text, left.format)) || left.text);
      } catch (e) {
        return `Your changes to "${name}" couldn't be saved: ${plain(e)}`;
      }
    }
    await backups.drop(p);
    return null;
  });
  // p: the file to show, or null for none, when the main page has something to show there.
  fromPage('edit-show', async (p, focus) => {
    if (!view) return;
    const on = files.has(p);
    if (on) await ask('show', p);
    // Hidden with the keyboard still on it, nothing would have the keyboard.
    if (!on && view.webContents.isFocused()) win.webContents.focus();
    view.setVisible(on);
    // Only from the main page: the Open panel may have the keyboard by now.
    if (on && focus && win.webContents.isFocused()) view.webContents.focus();
  });
  fromPage('edit-still', async () => {
    const still = await view?.webContents.capturePage().catch(() => null);
    return still && !still.isEmpty() ? still.toDataURL() : null;
  });
  fromPage('edit-bounds', (r) => {
    bounds = Object.fromEntries(['x', 'y', 'width', 'height'].map((k) => [k, Math.max(0, Math.round(Number(r?.[k]) || 0))]));
    view?.setBounds(bounds);
  });
  fromPage('edit-do', (what, arg) => (['save', 'find', 'zoom', 'say'].includes(what) ? ask(what, arg) : null));
  // Ends editing a file. False if the user chose to go on.
  fromPage('edit-close', (p) => settle([p]));
  fromPage('edit-changed', inTurn(async (p) => {
    const was = files.get(p);
    const st = was && (await fs.stat(p).catch(() => null));
    if (!st || (st.mtimeMs === was.time && st.size === was.size)) return;
    const now = await read(p).catch(() => null);
    if (!now || now.file.hash === was.hash) return;
    Object.assign(was, now.file);
    ask('changed', p, now.text, describe(was.format), was.format.eol);
  }));

  // ---------- from the editor ----------

  fromEditor('editor-save', inTurn(async (p, text) => {
    const file = files.get(p);
    if (!file || typeof text !== 'string' || !(await reaches(p))) return { error: 'This file can\'t be saved.' };
    try {
      const st = await fs.stat(p).catch(() => null);
      if (st && (st.mtimeMs !== file.time || st.size !== file.size)) {
        const now = await read(p).catch((e) => { if (e.code) throw e; });
        const was = file.hash;
        // Seen by the user from here on, so saving again goes over it.
        Object.assign(file, now ? now.file : { time: st.mtimeMs, size: st.size });
        if (!now) return { error: 'Another program changed this file, and it can\'t be edited here any more. Save again to put yours over it.' };
        if (file.hash !== was) return { changed: now.text, format: describe(file.format), eol: file.format.eol };
      }
      let bytes = encode(text, file.format);
      if (!bytes) {
        const { response } = await dialog.showMessageBox(win, {
          type: 'question', buttons: ['Save as UTF-8', 'Cancel'], cancelId: 1,
          message: `${path.basename(p)} is in an older encoding, ${NAMES[file.format.encoding]}, that doesn't have some of the letters you typed.`,
          detail: 'UTF-8 has them all, and nearly every program reads it.',
        });
        if (response !== 0) return { error: 'Not saved.' };
        file.format = { ...file.format, encoding: 'utf-8' };
        bytes = encode(text, file.format);
      }
      // The copy of the edits can be a second behind, and is what's left if the power goes now.
      if (dirty.has(p)) await backups.keep(p, text, file.hash, file.format).catch(() => {});
      await writeWhole(p, bytes);
      const after = await fs.stat(p);
      Object.assign(file, { time: after.mtimeMs, size: after.size, hash: hash(bytes) });
      return { format: describe(file.format) };
    } catch (e) {
      return { error: plain(e) };
    }
  }));
  fromEditor('editor-dirty', (p, on) => {
    if (!files.has(p)) return;
    if (on) dirty.add(p); else { dirty.delete(p); backups.drop(p); }
    tell('edit-dirty', p, on);
  });
  // unsettled: whether the user has yet to choose between these edits and another program's. It's asked again then.
  fromEditor('editor-backup', (p, text, unsettled) => files.has(p) && dirty.has(p) && typeof text === 'string' ? backups.keep(p, text, unsettled ? null : files.get(p).hash, files.get(p).format) : null);
  fromEditor('editor-text', (p, text) => tell('edit-text', p, text));
  fromEditor('editor-scroll', (p, at) => tell('edit-scroll', p, at));
  // A shortcut the editor has no use for, such as Ctrl+O, goes to the main page.
  fromEditor('editor-key', (key) => { win.webContents.focus(); tell('edit-key', key); });
  fromEditor('editor-answer', (id, value) => { waiting.get(id)?.(value); waiting.delete(id); });
  fromEditor('editor-dropped', (p) => dropped(p));
}

// With nothing left to edit, the editor's page ends after a while: it's a process of its own.
const IDLE = 60 * 1000;
let idle = null;
function endSoon() {
  clearTimeout(idle);
  if (view && !files.size) idle = setTimeout(() => {
    if (!view || files.size || waiting.size) return;
    const { webContents } = view;
    win.contentView.removeChildView(view);
    view = loaded = null;
    webContents.close();
  }, IDLE);
}

// The editor's page is gone, and what it held with it.
function forget() {
  clearTimeout(idle);
  view = loaded = null;
  files.clear();
  dirty.clear();
  for (const answer of waiting.values()) answer(null);
  waiting.clear();
}

function createView() {
  clearTimeout(idle);
  if (view) return loaded;
  view = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'preload.js') } });
  view.setBackgroundColor('#00000000');
  view.setVisible(false);
  view.setBounds(bounds);
  view.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  view.webContents.on('will-frame-navigate', (e) => e.preventDefault());
  win.contentView.addChildView(view);
  // Stopped, it's made anew when next asked for. Unsaved edits are in the backups.
  view.webContents.on('render-process-gone', (_e, { reason }) => {
    if (reason === 'clean-exit' || !win) return;
    const { webContents } = view;
    win.contentView.removeChildView(view);
    setImmediate(() => webContents.close());
    forget();
    win.webContents.send('edit-lost');
  });
  return (loaded = view.webContents.loadFile(path.join(__dirname, 'index.html')));
}

// Asks about unsaved changes in these files, saves them if wanted, and ends their editing.
// False if the user cancels or a file can't be saved.
async function settle(paths) {
  const unsaved = paths.filter((p) => dirty.has(p));
  if (unsaved.length) {
    const one = unsaved.length === 1;
    const { response } = await dialog.showMessageBox(win, {
      type: 'question', buttons: [one ? 'Save' : 'Save all', 'Don\'t save', 'Cancel'], defaultId: 0, cancelId: 2, noLink: true,
      message: one ? `Save your changes to ${path.basename(unsaved[0])}?` : `Save your changes to ${unsaved.length} files?`,
      detail: one ? undefined : unsaved.map((p) => path.basename(p)).join('\n'),
    });
    if (response === 2) return false;
    if (response === 0) for (const p of unsaved) {
      if (await ask('save', p)) continue;
      win?.webContents.send('open-path', p);  // to show what's in the way
      return false;
    }
  }
  for (const p of paths) {
    if (!files.delete(p)) continue;
    dirty.delete(p);
    await backups.drop(p);
    ask('close', p);
  }
  endSoon();
  return true;
}

// The page that shows files stopped, and starts again: it asks for what it needs then.
function setEditorAside() {
  view?.setVisible(false);
  for (const p of [...files.keys()].filter((f) => !dirty.has(f))) { files.delete(p); ask('close', p); }
}

function attachEditor(parent) {
  win = parent;
  // Closing the window waits for an answer about unsaved changes, then closes again.
  win.on('close', (e) => {
    if (!dirty.size) return;
    e.preventDefault();
    settle([...files.keys()]).then((ok) => ok && win?.close());
  });
  // The window stays after all, for a signature that isn't saved, but editing has ended.
  win.webContents.on('will-prevent-unload', (e) => { if (!e.defaultPrevented && !files.size) win.webContents.send('edit-lost'); });
  win.on('closed', () => {
    const old = view;
    win = null;
    forget();
    old?.webContents?.close();  // it wouldn't go with the window
  });
}

module.exports = { setupEditor, attachEditor, setEditorAside, settleAll: () => settle([...files.keys()]) };
