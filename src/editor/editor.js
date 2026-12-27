// The editor page. Each file keeps its own text, undo history and place while others show.

const $ = (id) => document.getElementById(id);
if (window.api.linux) document.documentElement.classList.add('linux');
// saved: the text on disk. conflict: the text another program wrote meanwhile, until settled.
const files = new Map();  // path -> { state, place, saved, name, format, eol, language, conflict, isDirty }
let shown = null;
const view = new CM.EditorView({ parent: $('editor') });

const merge = new CM.Compartment();
const wrap = new CM.Compartment();
const ends = new CM.Compartment();
// With mixed line endings, \r stays in the text, so untouched lines keep theirs.
const endsOf = (eol) => (eol === 'mixed'
  ? [CM.EditorState.lineSeparator.of('\n'), CM.highlightSpecialChars({ specialChars: /[\u0000-\u0008\u000e-\u001f\u200b\u202a-\u202e\u2066-\u2069\ufeff]/g })]
  : CM.highlightSpecialChars());
const isMarkdown = (name) => /\.(md|markdown)$/i.test(name);

// ---------- one file's state ----------

function foldArrow(open) {
  const el = document.createElement('span');
  el.className = 'fold' + (open ? '' : ' closed');
  el.title = open ? 'Fold' : 'Unfold';
  el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  return el;
}

// The width of an indent, as the file has it: tabs, or the spaces most indented lines step by.
function indentOf(text) {
  const lines = text.slice(0, 200000).split('\n');
  const tabs = lines.filter((l) => l[0] === '\t').length;
  const steps = new Map();
  let last = 0;
  for (const l of lines) {
    if (!l.trim() || l[0] === '\t') continue;
    const n = l.length - l.trimStart().length;
    if (n > last && n - last <= 8) steps.set(n - last, (steps.get(n - last) || 0) + 1);
    last = n;
  }
  const [step, count] = [...steps].sort((a, b) => b[1] - a[1])[0] || [2, 0];
  return tabs > count ? '\t' : ' '.repeat(step);
}

async function makeState(path, text, eol) {
  const name = path.split(/[\\/]/).pop();
  const about = CM.LanguageDescription.matchFilename(CM.languages, name);
  const language = await about?.load().catch(() => null);
  const prose = isMarkdown(name) || /\.(txt|log)$/i.test(name) || !name.includes('.');
  files.set(path, { name, language: about?.name || 'Text' });
  // Alt+← and Alt+→ go back and forward between files, as in the rest of Paperview.
  const keys = CM.defaultKeymap.filter((k) => !/^Alt-Arrow(Left|Right)$/.test(k.key));
  return CM.EditorState.create({
    doc: text,
    extensions: [
      ends.of(endsOf(eol)),
      CM.lineNumbers(), CM.foldGutter({ markerDOM: foldArrow }), CM.highlightActiveLine(), CM.highlightActiveLineGutter(),
      CM.history(), CM.drawSelection(), CM.dropCursor(), CM.EditorState.allowMultipleSelections.of(true), CM.rectangularSelection(), CM.crosshairCursor(),
      CM.indentOnInput(), CM.indentUnit.of(indentOf(text)), CM.bracketMatching(), CM.closeBrackets(), CM.highlightSelectionMatches(),
      CM.search({ top: true }), CM.syntaxHighlighting(CM.classHighlighter),
      language || [], merge.of([]), wrap.of(prose ? CM.EditorView.lineWrapping : []),
      CM.keymap.of([
        { key: 'Mod-s', run: () => { save(); return true; }, preventDefault: true },
        { key: 'Alt-z', run: toggleWrap },
        ...CM.closeBracketsKeymap, ...keys, ...CM.searchKeymap, ...CM.historyKeymap, ...CM.foldKeymap, CM.indentWithTab,
      ]),
      CM.EditorView.contentAttributes.of({ 'aria-label': name }),
      CM.EditorView.updateListener.of((u) => {
        if (u.docChanged) edited();
        if (u.docChanged || u.selectionSet) showWhere();
      }),
    ],
  });
}

const stateOf = (path) => (path === shown ? view.state : files.get(path).state);
function apply(path, change) {
  if (path === shown) view.dispatch(change);
  else files.get(path).state = files.get(path).state.update(change).state;
}

function markDirty(path) {
  const f = files.get(path);
  const now = !stateOf(path).doc.eq(f.saved);
  if (now === f.isDirty) return;
  f.isDirty = now;
  window.api.dirty(path, now);
}

let previewTimer;
function sendText(wait) {
  clearTimeout(previewTimer);
  const html = /\.html?$/i.test(shown);
  if (!html && !isMarkdown(files.get(shown).name)) return;
  if (html && wait) wait = 500;  // the page loads anew each time
  const path = shown;
  previewTimer = setTimeout(() => path === shown && window.api.text(path, view.state.doc.toString()), wait);
}

// A copy of the unsaved text, a second after the first change it doesn't have yet.
let backupTimer;
function backUp() {
  clearTimeout(backupTimer);
  backupTimer = null;
  if (files.get(shown)?.isDirty) window.api.backup(shown, view.state.doc.toString(), files.get(shown).conflict !== undefined);
}

function edited() {
  markDirty(shown);
  sendText(300);
  backupTimer ||= setTimeout(backUp, 1000);
}

// ---------- showing ----------

function show(path) {
  if (path === shown) return;
  leave();
  const f = files.get(path);
  shown = path;
  view.setState(f.state);
  if (f.place) view.dispatch({ effects: f.place });
  $('conflict').hidden = f.conflict === undefined;
  $('language').textContent = f.language;
  $('format').textContent = f.format;
  showWhere();
  sendText(0);
}

function leave() {
  if (backupTimer) backUp();
  const f = files.get(shown);
  if (f) Object.assign(f, { state: view.state, place: view.scrollSnapshot() });
  shown = null;
}

function showWhere() {
  const { main, ranges } = view.state.selection;
  const line = view.state.doc.lineAt(main.head);
  const picked = ranges.reduce((n, r) => n + r.to - r.from, 0);
  $('where').textContent = `Line ${line.number}, column ${main.head - line.from + 1}` + (picked ? ` (${picked.toLocaleString()} selected)` : '') + (ranges.length > 1 ? `, ${ranges.length} cursors` : '');
}

let sayTimer;
function say(text, ms = 2500) {
  $('said').textContent = text;
  clearTimeout(sayTimer);
  sayTimer = setTimeout(() => ($('said').textContent = ''), ms);
}

function toggleWrap() {
  const on = wrap.get(view.state) !== CM.EditorView.lineWrapping;
  view.dispatch({ effects: wrap.reconfigure(on ? CM.EditorView.lineWrapping : []) });
  say(on ? 'Long lines wrap.' : 'Long lines run on.');
  return true;
}

let size = Number(localStorage.getItem('editorSize')) || 13;
function zoom(step) {
  size = step ? Math.min(32, Math.max(8, size + step)) : 13;
  localStorage.setItem('editorSize', size);
  showSize();
}
function showSize() {
  document.body.style.setProperty('--size', size + 'px');
  view.requestMeasure();
}
showSize();

// ---------- saving, and files changed by other programs ----------

// True once the file on disk has this text.
async function save(path = shown) {
  const f = files.get(path);
  if (!f) return false;
  const doc = stateOf(path).doc;
  const r = await window.api.save(path, doc.toString());
  if (r.changed !== undefined) {
    endLike(path, r.format, r.eol);
    showConflict(path, r.changed);
    return false;
  }
  if (r.error) {
    say(r.error, 8000);
    return false;
  }
  f.saved = doc;
  f.format = r.format;
  if (f.conflict !== undefined) endConflict(path);
  if (path === shown) $('format').textContent = r.format;
  markDirty(path);
  say('Saved.');
  return true;
}

// Another program can change how the lines end too. The text here follows, each line with the ending it had.
function endLike(path, format, eol) {
  const f = files.get(path), was = f.eol;
  Object.assign(f, { format, eol });
  if (path === shown) $('format').textContent = format;
  if ((was === 'mixed') === (eol === 'mixed')) return;
  apply(path, { effects: ends.reconfigure(endsOf(eol)) });
  const { doc } = stateOf(path), text = doc.toString(), changes = [];
  if (eol !== 'mixed') for (let at = 0; (at = text.indexOf('\r', at)) >= 0; at++) changes.push({ from: at, to: at + 1 });
  else if (was === 'CRLF') for (let n = 1; n < doc.lines; n++) changes.push({ from: doc.line(n).to, insert: '\r' });
  apply(path, { changes, annotations: CM.Transaction.addToHistory.of(false) });
}

// The other program's text goes in as the one saved. With nothing unsaved it simply shows;
// otherwise both stay in view until the user picks, or merges them piece by piece.
function changed(path, text, format, eol) {
  const f = files.get(path);
  if (!f) return;
  const untouched = stateOf(path).doc.eq(f.saved);
  endLike(path, format, eol);
  if (untouched) replaceText(path, text);
  else showConflict(path, text);
}

function replaceText(path, text) {
  const state = stateOf(path);
  const insert = state.toText(text);
  const at = Math.min(state.selection.main.head, insert.length);
  files.get(path).saved = insert;
  apply(path, { changes: { from: 0, to: state.doc.length, insert }, selection: { anchor: at } });
  markDirty(path);
}

function showConflict(path, text) {
  const f = files.get(path);
  const state = stateOf(path);
  f.conflict = text;
  f.saved = state.toText(text);
  apply(path, { effects: merge.reconfigure(CM.unifiedMergeView({
    original: f.saved,
    mergeControls: (type, action) => {
      const b = document.createElement('button');
      b.className = 'cm-button';
      b.textContent = type === 'accept' ? 'Keep mine' : 'Take disk';
      b.onmousedown = action;
      return b;
    },
  })) });
  if (path === shown) $('conflict').hidden = false;
  markDirty(path);
}

function endConflict(path) {
  files.get(path).conflict = undefined;
  apply(path, { effects: merge.reconfigure([]) });
  if (path === shown) $('conflict').hidden = true;
}

$('keep-mine').onclick = () => { endConflict(shown); backUp(); view.focus(); say('Press Ctrl+S to save yours over it.', 5000); };
$('take-disk').onclick = () => { const text = files.get(shown).conflict; endConflict(shown); replaceText(shown, text); view.focus(); };

// ---------- asked by the main process ----------

const answers = {
  async open(path, text, format, eol, line) {
    let state = await makeState(path, text, eol);
    const saved = state.doc, from = saved.line(Math.min(line, saved.lines)).from;
    if (from) state = state.update({ selection: { anchor: from } }).state;
    Object.assign(files.get(path), { state, saved, place: from ? CM.EditorView.scrollIntoView(from, { y: 'start', yMargin: 0 }) : undefined, format, eol, conflict: undefined, isDirty: false });
  },
  // text: the edits. disk: what's saved now, if that isn't what they were made on.
  restore(path, text, disk) {
    const state = stateOf(path);
    apply(path, { changes: { from: 0, to: state.doc.length, insert: state.toText(text) } });
    if (disk === null) markDirty(path);
    else showConflict(path, disk);
  },
  show(path) { show(path); view.focus(); },
  close(path) {
    if (path === shown) { shown = null; view.setState(CM.EditorState.create({})); $('conflict').hidden = true; }
    files.delete(path);
  },
  save: (path) => save(path || shown),
  find(text) {
    CM.openSearchPanel(view);
    if (text) view.dispatch({ effects: CM.setSearchQuery.of(new CM.SearchQuery({ search: text })) });
  },
  zoom,
  say,
  changed,
};
window.api.onAsk((what, args) => answers[what](...args));

// Shortcuts the editor doesn't use are Paperview's: Ctrl+O, Ctrl+B, F1 and so on.
window.addEventListener('keydown', (e) => {
  if (e.defaultPrevented || ['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
  const mod = e.ctrlKey || e.metaKey;
  // Without Latin letters on the keyboard, the key goes by its place.
  const key = /^[^\x00-\x7f]+$/.test(e.key) && /^Key[A-Z]$/.test(e.code) ? e.code[3].toLowerCase() : e.key;
  // In the find and replace boxes, these change what's typed there.
  if (mod && !e.altKey && e.target.matches('input') && ['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'z', 'y'].includes(key.length === 1 ? key.toLowerCase() : key)) return;
  if (mod && ['=', '+', '-', '0'].includes(e.key)) { e.preventDefault(); return zoom(e.key === '0' ? 0 : e.key === '-' ? -1 : 1); }
  // Copy, paste and AltGr letters stay here.
  if ((mod && e.altKey && e.key.length === 1 && e.key.toLowerCase() !== 'h') || (mod && ['c', 'v', 'x', 'a', 'insert'].includes(key.toLowerCase()))) return;
  if (!mod && !e.altKey && !/^F\d+$/.test(e.key)) return;
  e.preventDefault();
  window.api.key({ key, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, altKey: e.altKey, metaKey: e.metaKey });
});
window.addEventListener('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); zoom(e.deltaY < 0 ? 1 : -1); } }, { passive: false });

let scrollFrame;
view.scrollDOM.addEventListener('scroll', () => {
  cancelAnimationFrame(scrollFrame);
  scrollFrame = requestAnimationFrame(() => {
    if (!shown || !isMarkdown(files.get(shown).name)) return;
    const { scrollTop, scrollHeight, clientHeight } = view.scrollDOM;
    window.api.scroll(shown, scrollHeight > clientHeight ? scrollTop / (scrollHeight - clientHeight) : 0);
  });
}, { passive: true });

// A file dropped here opens; text dragged within the editor moves as usual.
document.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }, true);
document.addEventListener('drop', (e) => {
  if (!e.dataTransfer.files.length) return;
  e.preventDefault();
  e.stopPropagation();
  window.api.dropped(e.dataTransfer.files[0]);
}, true);
