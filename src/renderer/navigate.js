// Getting around: quick open (Ctrl+O), back and forward (Alt+← →, mouse side buttons),
// the page indicator with go to page, and remembering the place in each file.

// ---------- quick open ----------

// searching: goes up with each search inside files, and with whatever ends one, so results that
// come after that are dropped.
// typed, files, among: what was typed last, the list it was looked for in, and which could still match.
// folders: those right in the folder that's shown. inside: whether it's the results of a search inside files that show.
const quick = { items: [], folders: [], inside: false, pick: 0, searching: 0, typed: '', files: null, among: null };
const QUICK_MAX = 60;

// aside: to show the one picked beside the open file.
function openQuick(aside = false) {
  quick.aside = aside === true;
  if (!state.files.length && !visitedFiles().length) return quick.aside ? window.api.showPicker(listDir(), 'beside') : toast('Open a folder first.');
  $('quick-input').value = '';
  $('quick-input').placeholder = quick.aside ? 'Show beside this one: find a file' : `Find a file in ${baseName(listRoot()) || listDir()}`;
  $('quick-dialog').showModal();
  $('quick-input').focus();
  quick.folders = [];
  fillQuick();
  if (!quick.aside) listFoldersHere();
}

// They come after the recent files, so nothing moves as they do. A folder with none in it has those of the open one.
async function listFoldersHere() {
  for (const dir of new Set([placeShown(), listRoot()].filter(Boolean).map(trimSep))) {
    const found = await window.api.listFolder(dir).catch(() => null);
    const names = (found?.dirs || []).filter((name) => !isSystemFolder(name) && !hiddenBy(name, dir + SEP + name).length).sort(byName);
    if (!names.length) continue;
    quick.folders = names.map((name) => dir + SEP + name);
    if (!$('quick-dialog').open || quick.inside) return;
    const { pick } = quick;
    fillQuick();
    if (!$('quick-input').value) { quick.pick = pick; markQuick(); }
    return;
  }
}

// With nothing to look through yet, the Open panel.
const search = () => (state.files.length || visitedFiles().length ? openQuick() : openPicker());

function fillQuick() {
  quick.searching++;
  quick.inside = false;
  const root = listRoot();
  const q = $('quick-input').value.trim().toLowerCase().replace(/\s+/g, '');
  if (!q) {
    // Nothing typed yet: files with unsaved edits, then the ones opened last.
    quick.items = [...new Set([...[...edit.files.keys()].filter(unsaved), ...visitedFiles().reverse()])].filter((p) => p !== state.path).slice(0, quick.aside ? 12 : 5)
      .map((p) => ({ path: p, recent: true }));
    quick.items.push(...quick.folders.map((folder) => ({ folder, here: true })));
  } else {
    const typed = $('quick-input').value.trim().toLowerCase();
    const rels = lowerPaths(state.files, root);
    // As fzf does: a longer word can only match what the shorter one did, and only the best
    // are put in order. Another word can match more, as only the last has to be in the name.
    const narrower = quick.files === state.files && typed.startsWith(quick.typed) && !/\s/.test(typed);
    const among = [], best = [];
    const better = (a, b) => b.score - a.score || a.path.length - b.path.length;
    const look = (i) => {
      const score = Math.max(nameScore(typed, rels[i]), rels[i].includes(q) ? IN_A_ROW : -1);
      if (score < 0) return;
      among.push(i);
      const it = { path: state.files[i], score };
      if (best.length === QUICK_MAX && better(best.at(-1), it) <= 0) return;
      let at = best.length;
      while (at && better(best[at - 1], it) > 0) at--;
      best.splice(at, 0, it);
      if (best.length > QUICK_MAX) best.pop();
    };
    if (narrower) quick.among.forEach(look);
    else for (let i = 0; i < state.files.length; i++) look(i);
    Object.assign(quick, { typed, files: state.files, among });
    // Scattered letters are worth showing only when nothing matches better.
    quick.items = best[0]?.score >= IN_A_ROW ? best.filter((x) => x.score >= IN_A_ROW) : best;
    // Folders by their name, before the files.
    const named = (list, is) => list.filter((d) => is(baseName(trimSep(d)).toLowerCase()));
    if (!quick.aside) quick.items = [...named(pins.list, (n) => n.startsWith(typed)).map((folder) => ({ folder })), ...named(quick.folders, (n) => n.includes(typed)).filter((d) => pinOf(d) < 0 || !baseName(d).toLowerCase().startsWith(typed)).map((folder) => ({ folder, here: true })), ...quick.items];
    const text = $('quick-input').value.trim();
    if (text.length >= 2 && state.files.length) quick.items.push({ search: text });
  }
  quick.items.push({ elsewhere: true });
  showQuick(q ? 'No files match.' : '');
}

function showQuick(empty) {
  const root = listRoot();
  quick.pick = 0;
  const list = $('quick-list');
  list.replaceChildren(...quick.items.map((it, i) => {
    const li = document.createElement('li');
    li.role = 'option';
    li.id = 'quick-option-' + i;
    li.innerHTML = `${icon(it.search ? 'search' : it.elsewhere ? 'drive' : it.folder ? 'folder' : iconOf(it.path))}<span class="qname"></span><span class="qdir"></span><span class="qnote"></span>`;
    const at = it.path || it.folder, where = it.here ? '' : it.folder ? dirName(trimSep(it.folder)) : it.path && (it.path.startsWith(root + SEP) ? dirName(it.path).slice(root.length + 1) : dirName(it.path));
    if (it.elsewhere) {
      li.classList.add('elsewhere');
      li.querySelector('.qname').textContent = 'Look everywhere…';
    } else if (it.search) li.querySelector('.qname').textContent = `Search inside files for "${it.search}"`;
    else if (it.line) {
      li.classList.add('hit');
      const name = li.querySelector('.qname');
      name.append(baseName(it.path) + '  ');
      const text = Object.assign(document.createElement('span'), { className: 'qtext' });
      text.append(it.line.before, Object.assign(document.createElement('mark'), { textContent: it.line.match }), it.line.after);
      name.append(text);
    } else li.querySelector('.qname').textContent = baseName(trimSep(at));
    li.querySelector('.qdir').textContent = it.line ? '' : where || '';
    li.querySelector('.qnote').textContent = it.elsewhere ? 'or type a path' : it.folder && !it.here ? 'Folder' : it.recent && unsaved(it.path) ? 'Not saved' : '';
    li.title = it.path || '';
    li.onpointerdown = (e) => e.preventDefault();
    li.onclick = (e) => chooseQuick(i, e.ctrlKey || e.metaKey);
    return li;
  }));
  if (!quick.items.length && empty) {
    const li = document.createElement('li');
    li.className = 'none';
    li.textContent = empty;
    list.append(li);
  }
  markQuick();
}

// The first three lines in each listed file that hold the text: Word, slides, sheets and text files
// read by the main process, PDFs here with PDF.js.
async function searchInside(text) {
  const seq = ++quick.searching;
  quick.inside = true;
  quick.items = [];
  showQuick(`Searching ${state.files.length.toLocaleString()} files…`);
  const pdfs = state.files.filter((f) => kindOf(f) === 'pdf');
  const order = new Map(state.files.map((f, i) => [f, i]));
  const found = [];
  let reading;  // the row that says how many PDFs are left
  // PDFs take longest, so the rest show first and PDFs join as they're read.
  const show = (more, left) => {
    if (seq !== quick.searching) return;
    const note = `Still reading ${left} PDF${left === 1 ? '' : 's'}…`;
    if (reading && left && !more.length) return void (reading.textContent = note);
    const picked = quick.pick && quick.items[quick.pick].line, top = $('quick-list').scrollTop;
    found.push(...more);
    quick.items = found.sort((a, b) => order.get(a.path) - order.get(b.path))
      .flatMap((f) => f.lines.map((line) => ({ path: f.path, line, query: text })));
    showQuick(left ? '' : `No file holds "${text}".`);
    if (left) $('quick-list').append(reading = Object.assign(document.createElement('li'), { className: 'none', textContent: note }));
    $('quick-list').scrollTop = top;
    if (!picked) return;
    quick.pick = quick.items.findIndex((it) => it.line === picked);
    markQuick();
  };
  const rest = busy(window.api.searchText(state.files.filter((f) => kindOf(f) !== 'pdf'), text));
  let left = pdfs.length;
  show(await rest, left);
  for (const f of pdfs) {
    if (seq !== quick.searching) return;
    show(await searchPdf(f, text), --left);
  }
}

const pdfText = new Map();  // path -> { time, text }
async function searchPdf(f, text) {
  const q = text.toLowerCase();
  const time = await timeOf(f);
  if (pdfText.get(f)?.time !== time) {
    pdfText.set(f, { time, text: (async () => {
      const bytes = await readPreview(f);
      if (!bytes) return '';
      const task = startPdf(await loadPdf(), bytes);
      try {
        const doc = await task.promise;
        const pages = [];
        for (let i = 1; i <= doc.numPages; i++) pages.push((await (await doc.getPage(i)).getTextContent()).items.map((t) => t.str + (t.hasEOL ? '\n' : '')).join(''));
        return pages.join('\n');
      } finally {
        task.destroy();
      }
    })().catch(() => '') });
  }
  const lines = (await pdfText.get(f).text).split('\n');
  const hits = [];
  for (let i = 0; i < lines.length && hits.length < 3; i++) {
    const at = lines[i].toLowerCase().indexOf(q);
    if (at >= 0) hits.push({ line: i + 1, before: lines[i].slice(Math.max(0, at - 50), at), match: lines[i].substr(at, q.length), after: lines[i].slice(at + q.length, at + q.length + 70) });
  }
  return hits.length ? [{ path: f, lines: hits }] : [];
}

function markQuick() {
  [...$('quick-list').children].forEach((li, i) => li.setAttribute('aria-selected', i === quick.pick && !li.classList.contains('none')));
  $('quick-list').children[quick.pick]?.scrollIntoView({ block: 'nearest' });
  $('quick-input').setAttribute('aria-activedescendant', quick.items.length ? 'quick-option-' + quick.pick : '');
}

// aside: beside the open file.
function chooseQuick(i = quick.pick, aside = false) {
  const it = quick.items[i];
  if (!it) return;
  if (it.search) return searchInside(it.search);
  $('quick-dialog').close();
  if (it.elsewhere) return window.api.showPicker(listDir(), quick.aside ? 'beside' : 'open');
  if (it.here) return showFolder(it.folder);
  if (it.folder) return openFolder(it.folder);
  if ((aside || quick.aside) && state.path) return openBeside(it.path);
  // A line found inside a file: open it at the first match.
  const find = () => {
    if (!it.query) return;
    $('find-input').value = it.query;
    openFind();
  };
  if (it.path !== state.path) return openAndList(it.path).then((ok) => ok && find());
  if (browsing()) leaveFolder();
  find();
}

// A path goes on in the Open panel, which knows every folder. It lies in the same place, with what's typed.
const IS_PATH = onLinux ? /^[/~]/ : /^([a-z]:|\\\\|\/|~)/i;
$('quick-input').addEventListener('input', () => {
  const typed = $('quick-input').value;
  if (!IS_PATH.test(typed.trim().replace(/^"/, ''))) return fillQuick();
  $('quick-dialog').close();
  window.api.showPicker(listDir(), quick.aside ? 'beside' : 'open', 0, typed);
});
$('quick-input').addEventListener('keydown', (e) => {
  const n = quick.items.length;
  if (e.key === 'ArrowDown' && n) quick.pick = (quick.pick + 1) % n;
  else if (e.key === 'ArrowUp' && n) quick.pick = (quick.pick - 1 + n) % n;
  else if (e.key === 'Enter') {
    e.preventDefault();  // or it would press the button that gets the keyboard back
    return chooseQuick(quick.pick, e.ctrlKey || e.metaKey);
  }
  else return;
  e.preventDefault();
  markQuick();
});
$('quick-dialog').addEventListener('close', () => { quick.searching++; quick.files = quick.among = null; });
$('quick-dialog').addEventListener('click', (e) => e.target === $('quick-dialog') && $('quick-dialog').close());

// ---------- back and forward ----------

// stack: a path for each file, { root, folder } for each folder browsed.
// moving: the visit being gone back or forward to, or null.
// roots: the folder the list had when a file was last visited, to go back to with it.
const history_ = { stack: [], index: -1, moving: null, passing: false, roots: new Map() };
const visitedFiles = () => history_.stack.filter((v) => typeof v === 'string');

const sameVisit = (a, b) => a === b || Boolean(a?.root && a.root === b?.root && a.folder === b.folder);

// Called after a file or folder is shown. Going back and forward moves along the list
// instead. Files looked through one after another count as one stop.
let sessionTimer;
function rememberVisit(visit) {
  // Kept as it goes, for when there's no chance to at the end.
  clearTimeout(sessionTimer);
  sessionTimer = setTimeout(saveSession, 1000);
  // Flipped back to, a file shows while the other one's folder is still listed.
  if (typeof visit === 'string' && state.root && (isInside(visit, state.root) || !history_.roots.has(visit))) history_.roots.set(visit, state.root);
  // Opening something else meanwhile is a visit like any other.
  if (sameVisit(history_.moving, visit) || sameVisit(history_.stack[history_.index], visit)) return;
  const passing = Boolean(follow.opening) && follow.opening === visit;
  history_.stack.splice(history_.index + (passing && history_.passing ? 0 : 1));
  history_.stack.push(visit);
  if (history_.stack.length > 100) history_.stack.shift();
  history_.index = history_.stack.length - 1;
  history_.passing = passing;
}

// true once shown, false if it's already in the window or gone.
async function revisit(visit) {
  const root = typeof visit === 'string' && history_.roots.get(visit);
  const before = state.root, open = state.path;
  if (root && root !== before) await openFolder(root, true);
  if (typeof visit !== 'string') {
    if (listDir() !== visit.root) await openFolder(visit.root, true);
    return listDir() === visit.root && showFolder(visit.folder);
  }
  if (visit !== open) {
    const opened = await openPath(visit);
    // The user kept the file that's open, so its list comes back too.
    if (opened === undefined && open === state.path && before && root && root !== before && root === state.root) await openFolder(before, true);
    return opened;
  }
  if (!browsing()) return false;
  leaveFolder();
  return true;
}

// A file that no longer opens is dropped from the list and the step goes on past it.
async function goHistory(delta) {
  if (history_.moving) return;
  stopFollowing();
  history_.passing = false;
  try {
    for (;;) {
      const to = history_.index + delta;
      const visit = history_.stack[to];
      if (!visit) return;
      history_.moving = visit;
      const opened = await revisit(visit);
      if (opened) history_.index = to;
      if (opened !== false) return;
      history_.stack.splice(to, 1);
      if (delta < 0) history_.index--;
    }
  } finally {
    history_.moving = null;
  }
}
// Mouse side buttons, as in a browser.
window.addEventListener('mouseup', (e) => {
  if (e.button !== 3 && e.button !== 4) return;
  e.preventDefault();
  if (document.querySelector('dialog[open]')) return;
  goHistory(e.button === 3 ? -1 : 1);
});

// ---------- page indicator and go to page ----------

function updatePageIndicator() {
  const all = pages();
  const btn = $('btn-page');
  btn.hidden = all.length < 2 || !$('page-input').hidden;
  if (btn.hidden) return;
  const i = Math.max(0, all.indexOf(visiblePage()));
  btn.textContent = `${i + 1} / ${all.length}`;
  btn.setAttribute('aria-label', `${state.kind === 'pptx' ? 'Slide' : 'Page'} ${i + 1} of ${all.length}`);
}

function goToPage(n) {
  const page = pages()[n - 1];
  if (!page) return;
  viewer.scrollTop += page.getBoundingClientRect().top - viewer.getBoundingClientRect().top - 12;
}

// From the page at the top of the window. Partway down one, back goes to its start first.
function stepPage(way) {
  const all = pages(), top = viewer.getBoundingClientRect().top, from = (page) => page.getBoundingClientRect().top - top;
  if (all.length < 2) return;
  const at = Math.max(0, all.findLastIndex((page) => from(page) < 40));
  goToPage(at + 1 + (way < 0 && from(all[at]) < -40 ? 0 : way));
}

// The indicator turns into a box to type a page number in.
function askPage() {
  const btn = $('btn-page');
  if (btn.hidden) return;
  const box = $('page-input');
  box.max = pages().length;
  box.value = Math.max(1, pages().indexOf(visiblePage()) + 1);
  btn.hidden = true;
  box.hidden = false;
  box.focus();
  box.select();
}

function endAskPage(go) {
  const box = $('page-input');
  if (box.hidden) return;
  if (go) goToPage(Math.min(pages().length, Math.max(1, Number(box.value) || 1)));
  box.hidden = true;
  updatePageIndicator();
}

$('btn-page').onclick = askPage;
$('page-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') endAskPage(true);
  else if (e.key === 'Escape') endAskPage(false);
  else return;
  e.preventDefault();
  e.stopPropagation();
});
$('page-input').addEventListener('blur', () => endAskPage(false));
let pageFrame;
viewer.addEventListener('scroll', () => { cancelAnimationFrame(pageFrame); pageFrame = requestAnimationFrame(updatePageIndicator); }, { passive: true });

// ---------- the place in each file ----------

// Where each file was left: how far down (as a share of its height, so a different window
// size still lands close) and its zoom. The 300 most recent files are kept.
const PLACES = 'places';
const places = () => stored(PLACES) || {};

function savePlace() {
  if (!state.path || !viewer.scrollHeight || state.view?.changes || state.presenting) return;
  const all = places();
  all[state.path] = { at: viewer.scrollTop / viewer.scrollHeight, zoom: state.zoom, fit: state.fit, mark: state.view?.mark?.() || undefined, t: Date.now() };
  const keys = Object.keys(all);
  if (keys.length > 300) keys.sort((a, b) => all[a].t - all[b].t).slice(0, keys.length - 300).forEach((k) => delete all[k]);
  localStorage.setItem(PLACES, JSON.stringify(all));
}

// Returns true if the file had a place to go back to.
function restorePlace(path) {
  const p = places()[path];
  if (!p) return false;
  state.fit = p.fit;
  applyZoom(p.fit ? fitZoom() : p.zoom);
  if (p.mark && state.view?.toMark) state.view.toMark(p.mark);
  else viewer.scrollTop = p.at * viewer.scrollHeight;
  return true;
}
