// What changed since the last commit in the Git repositories under the listed folder, and in
// the one you're in: colours in the file list, a count on each repository, a tree of only the
// changed files, and each file with what it was before. It only looks; src/git.js
// asks Git.

const changes = {
  repos: new Map(),   // root -> { root, branch, head, files: [{ path, kind, letter }] }, kind: new, edited or deleted
  marks: new Map(),   // path -> { kind, letter }, for every changed file in them
  folders: new Set(), // the folders those are in
  asking: new Map(),  // root -> the answer being waited for
  root: null,         // the repository whose changed files show in place of the file list, or null
  drawn: null,        // the paths the tree was last drawn with
  folded: new Set(),  // the folders folded there
  place: null,        // where the user is, and the repository that's in, or null
  here: null,
  flip: null,         // the open file, when it shows the other way than usual: see wantsDiff
  seq: 0,
  at: 0,
};
const MAX_REPOS = 30;

// The repository whose changes are listed, or null while the sidebar shows files.
const changesListed = () => changes.repos.get(changes.root) || null;
const kindOfChange = (path) => changes.marks.get(path)?.kind;
const isDeleted = (path) => kindOfChange(path) === 'deleted';
const DIFFED = new Set(['text', 'html', 'other']);
// Whether a file opens beside what it was. From the list of changes it does, and from the file
// list it doesn't, until the button in the toolbar says otherwise.
const wantsDiff = (path) => Boolean(kindOfChange(path)) && Boolean(changesListed() || underReview(path)) !== (changes.flip === path);
const flipDiff = (path) => (changes.flip = changes.flip === path ? null : path);

// ---------- asking Git ----------

// Asks about one repository. again: once more after an answer already on its way, which may
// have missed the latest change.
async function askRepo(root, again = false) {
  const running = changes.asking.get(root);
  if (running) {
    await running;
    if (!again || changes.asking.has(root)) return changes.asking.get(root);
  }
  const answer = window.api.gitChanges(root).catch(() => null).then(async (r) => { await afterPress(); learnRepo(root, r); });
  changes.asking.set(root, answer);
  await answer.finally(() => changes.asking.delete(root));
}

function learnRepo(root, r) {
  const was = changes.repos.get(root);
  const before = kindOfChange(state.path);
  // The same as before stays the same list, which isn't drawn again.
  if (r) r.paths = r.files.map((f) => f.path);
  if (r && was && JSON.stringify(was.files) === JSON.stringify(r.files)) Object.assign(r, { files: was.files, paths: was.paths });
  if (r) changes.repos.set(root, r);
  else changes.repos.delete(root);
  markAll();
  // A commit, or a change taken back, makes the open file's comparison out of date.
  if (!was || !state.path || !isInside(state.path, root) || editActive() || state.stamps.length) return;
  const now = kindOfChange(state.path);
  if (before === 'deleted' && !now) closeFile();
  else if ((before !== now || was.head !== r?.head) && (state.view?.changes || compare?.before || wantsDiff(state.path))) openPath(state.path, true);
}

// The repositories that show: those under the listed folder, the one the user is in, and those
// of a review.
const shownRepos = () => [...new Set([changes.here, ...review.repos, ...state.repos.slice(0, MAX_REPOS)])].filter(Boolean);

// Asks about the ones not known yet, or about all of them again. A few at a time.
async function askRepos(again = false) {
  const shown = shownRepos();
  for (const root of changes.repos.keys()) if (!shown.includes(root)) changes.repos.delete(root);
  const left = shown.filter((root) => again || !changes.repos.has(root));
  await Promise.all([1, 2, 3].map(async () => { while (left.length) await askRepo(left.shift(), again); }));
  changes.at = Date.now();
  markAll();
}

// Follows where the user is: the folder browsed, or the open file's.
async function followChanges(again = false) {
  const place = browsing() ? cards.dir : state.path ? dirName(state.path) : listDir();
  if (place !== changes.place) {
    changes.place = place;
    const seq = ++changes.seq;
    const root = place ? await window.api.gitRoot(place) : null;
    if (seq !== changes.seq) return;
    changes.here = root;
    if (changesListed() && changes.repos.has(root)) changes.root = root;
    drawChanges();
  } else if (!again) return;
  await askRepos(again);
}

// Files change while the user is elsewhere, so coming back asks again.
window.api.onWindowFocus(async () => {
  await freshenList();
  if (shownRepos().length && Date.now() - changes.at > 2000) followChanges(true);
});

// ---------- the file list ----------

function markAll() {
  changes.marks = new Map([...changes.repos.values()].flatMap((r) => r.files.map((f) => [f.path, f])));
  changes.folders = new Set();
  for (const { root, files } of changes.repos.values()) for (const f of files) {
    for (let dir = dirName(f.path); isInside(dir, root) || dir === root; dir = dirName(dir)) {
      if (changes.folders.has(dir)) break;
      changes.folders.add(dir);
    }
  }
  for (const li of [...drawn.values(), ...$('side-parents').children]) markRow(li);
  for (const card of $('cards-grid').children) markRow(card);
  drawChanges();
  updateTools();
}

const LETTERS = { U: 'New, not added to Git yet', A: 'New, added to Git', M: 'Edited', R: 'Renamed or moved', D: 'Deleted', '!': 'In conflict' };
function letterOf({ kind, letter }) {
  const el = document.createElement('span');
  el.className = 'letter';
  el.dataset.kind = kind;
  el.textContent = letter;
  el.title = LETTERS[letter];
  el.setAttribute('aria-label', el.title);
  return el;
}

const countText = (n) => (n === 1 ? '1 change' : `${n.toLocaleString()} changes`);

// A row of the list, or a card: in the colour of its change. In the list a file has Git's
// letter for it, and a repository says how many.
function markRow(el) {
  const path = el.dataset.drag;
  const kind = kindOfChange(path) || (changes.folders.has(path) ? 'edited' : '');
  if (kind !== (el.dataset.change || '')) kind ? (el.dataset.change = kind) : delete el.dataset.change;
  if (el.classList.contains('card')) return;
  const file = changes.marks.get(path), n = changes.repos.get(path)?.files.length;
  if (review.now) {
    el.querySelectorAll('.review-sign, .repo-changes, .letter').forEach((x) => x.remove());
    const sign = reviewSign(path);
    if (sign) el.append(sign);
    return;
  }
  el.querySelector('.review-sign')?.remove();
  const had = el.querySelector('.repo-changes, .letter');
  if ((had?.textContent || '') === (file?.letter || (n ? n.toLocaleString() : ''))) return;
  had?.remove();
  if (file) el.append(letterOf(file));
  if (!n) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.tabIndex = -1;
  b.className = 'repo-changes';
  b.textContent = n.toLocaleString();
  b.title = `${countText(n)} since the last commit`;
  b.setAttribute('aria-label', b.title);
  b.onclick = (e) => { e.stopPropagation(); showChanges(true, path); };
  el.append(b);
}

// ---------- the changed files ----------

function drawChanges() {
  if (changes.root && !changesListed()) return showChanges(false);  // it's gone
  const on = Boolean(changesListed());
  const repo = changesListed() || changes.repos.get(changes.here);
  const n = repo?.files.length || 0;
  const button = $('btn-changes');
  button.hidden = !repo;
  button.setAttribute('aria-pressed', on);
  button.classList.toggle('some', n > 0);
  button.title = (on ? 'Back to all files' : n ? `${countText(n)} since the last commit` : 'No changes since the last commit') + (repo?.branch ? `\nBranch: ${repo.branch}` : '');
  if (!on) return;
  $('side-title').textContent = baseName(repo.root);
  if (changes.drawn === repo.paths) return;
  changes.drawn = repo.paths;
  keepingPlace(renderList);
}

// Leaves only the changed files of a repository in the tree, or puts the rest back. The open file shows what
// changed in it, or itself again; if it hasn't changed, the first one that did opens.
async function showChanges(on, root = changes.here) {
  const repo = on ? changes.repos.get(root) : null;
  if (on ? !repo : !changes.root) return;
  const compared = state.view?.changes || compare?.before;
  if (!changes.root) tree.kept = $('side-list').scrollTop;
  Object.assign(changes, { root: on ? root : null, flip: null, drawn: repo?.paths, folded: new Set() });
  tree.top = on ? 0 : tree.kept;
  pickRows([]);
  renderList();
  drawChanges();
  if (!on) {
    if (isDeleted(state.path)) closeFile();
    else if (compared && !editActive()) await openPath(state.path, true);
    return;
  }
  if (editActive() || state.stamps.length) return;
  if (repo.files.some((f) => f.path === state.path)) {
    if (browsing()) leaveFolder();
    if (!compared) await openPath(state.path, true);
  } else if (repo.files.length) await openPath(treeOf(repo.paths, trimSep(root)).order[0]);
}

$('btn-diff').onclick = () => { flipDiff(state.path); openPath(state.path, true); };
$('btn-changes').onclick = () => showChanges(!changesListed());
// ---------- one file, before and after ----------

const linesOf = (text) => {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  if (lines.at(-1) === '') lines.pop();
  return lines;
};

// Coloured code as lines that each stand alone: a colour that runs over several is closed
// and opened again.
function colouredLines(html) {
  let open = [];
  return html.split('\n').map((line) => {
    const before = open.join('');
    open = [...open];
    for (const [tag] of line.matchAll(/<span[^>]*>|<\/span>/g)) tag === '</span>' ? open.pop() : open.push(tag);
    return before + line + '</span>'.repeat(open.length);
  });
}

// The characters of an element's text from one place to another.
function textRange(el, from, to) {
  const range = new Range();
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let at = 0, started = false;
  for (let n = walker.nextNode(); n; at += n.length, n = walker.nextNode()) {
    if (!started && from < at + n.length) { range.setStart(n, from - at); started = true; }
    if (to <= at + n.length) { range.setEnd(n, to - at); return range; }
  }
  return null;
}

// The words that differ between a line and the one that took its place. None if hardly
// anything is shared: then it's another line.
function wordChanges(was, is) {
  if (was.length > 1000 || is.length > 1000) return null;
  const [a, b] = [was, is].map((s) => s.match(/\w+|\s+|[^\w\s]/g) || []);
  const { removed, added } = Diff.diff(a, b, 300);
  const kept = a.filter((_w, i) => !removed.includes(i)).join('').trim().length;
  if (kept < Math.max(was.trim().length, is.trim().length) * 0.4) return null;
  const spans = (words, picked) => {
    const out = [], set = new Set(picked);
    let at = 0;
    words.forEach((w, i) => {
      if (set.has(i)) out.at(-1)?.[1] === at ? (out.at(-1)[1] = at + w.length) : out.push([at, at + w.length]);
      at += w.length;
    });
    return out;
  };
  return [spans(a, removed), spans(b, added)];
}

const NEAR = 3;  // unchanged lines kept around a change
const FOLD = 8;  // the fewest worth folding away
const ROWS = 100;  // in one block, which the browser skips while it's out of view
const MAX_DIFFED = 2 * 1024 * 1024;

// The two versions side by side, line by line, with long unchanged stretches folded away.
// null if they aren't text, or too long: then the file shows as usual.
async function renderChanges(before, now, host, path) {
  if (Math.max(before.length, now.length) > MAX_DIFFED || FileTypes.looksBinary(before) || FileTypes.looksBinary(now)) return null;
  const texts = [before, now].map(decodeText);
  const [a, b] = texts.map(linesOf);
  const { removed, added } = Diff.diff(a, b, 1500);
  const colours = await Promise.all(texts.map((t) => colorAside(t.replace(/\r\n?/g, '\n'), extOf(path)).then((html) => html && colouredLines(html)).catch(() => null)));

  // Rows of [line before, line now], each a number from 0 or -1, in runs that are changed or not.
  const gone = new Set(removed), fresh = new Set(added);
  const runs = [];
  for (let i = 0, j = 0; i < a.length || j < b.length;) {
    const rows = [], changed = gone.has(i) || fresh.has(j);
    if (changed) {
      const from = [i, j];
      while (gone.has(i)) i++;
      while (fresh.has(j)) j++;
      for (let n = 0; n < Math.max(i - from[0], j - from[1]); n++) rows.push([from[0] + n < i ? from[0] + n : -1, from[1] + n < j ? from[1] + n : -1]);
    } else while ((i < a.length || j < b.length) && !gone.has(i) && !fresh.has(j)) rows.push([i++, j++]);
    runs.push({ changed, rows });
  }

  const marks = [[], []];
  const side = (which, n, changed) => {
    const el = document.createElement('div');
    el.className = 'line' + (n < 0 ? ' none' : changed ? [' gone', ' fresh'][which] : '');
    el.dataset.n = n < 0 ? '' : n + 1;
    const code = document.createElement('code');
    if (n >= 0) colours[which] ? (code.innerHTML = colours[which][n] ?? '') : (code.textContent = [a, b][which][n]);
    el.append(code);
    return el;
  };
  const draw = (rows, changed) => {
    const blocks = [];
    for (let from = 0; from < rows.length; from += ROWS) {
      const part = rows.slice(from, from + ROWS);
      const block = document.createElement('div');
      block.className = 'change-rows';
      block.style.containIntrinsicHeight = `auto ${part.length * 19.5}px`;
      for (const [i, j] of part) {
        const row = document.createElement('div');
        row.className = 'row' + (changed ? ' changed' : '');
        row.append(side(0, i, changed), side(1, j, changed));
        block.append(row);
        const words = changed && i >= 0 && j >= 0 && wordChanges(a[i], b[j]);
        if (words) words.forEach((spans, w) => spans.forEach(([x, y]) => marks[w].push([row.children[w].firstChild, x, y])));
      }
      blocks.push(block);
    }
    return blocks;
  };
  const page = document.createElement('div');
  page.className = 'pv-page pv-text pv-changes' + (b.length ? '' : ' only-before');
  page.style.width = Math.max(560, Math.min(1700, viewer.clientWidth - 48)) + 'px';
  runs.forEach(({ changed, rows }, r) => {
    const head = r ? NEAR : 0, tail = r < runs.length - 1 ? NEAR : 0;
    if (changed || rows.length < head + tail + FOLD) return page.append(...draw(rows, changed));
    const hidden = rows.slice(head, rows.length - tail);
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'change-more';
    more.rows = hidden;
    more.textContent = `Show ${hidden.length.toLocaleString()} unchanged lines`;
    more.onclick = () => more.replaceWith(...draw(hidden, false));
    page.append(...draw(rows.slice(0, head), false), more, ...draw(rows.slice(rows.length - tail), false));
  });
  if (!runs.some((r) => r.changed)) page.prepend(Object.assign(document.createElement('p'), { className: 'change-same', textContent: 'The text is the same. Only its line endings or permissions changed.' }));
  // Selecting stays in the version it started in, so a copy holds one of them.
  page.addEventListener('pointerdown', (e) => {
    const line = e.target.closest('.line');
    if (line) page.dataset.picking = line.previousElementSibling ? 'now' : 'before';
  });
  const stack = document.createElement('div');
  stack.className = 'pv-stack';
  stack.append(page);
  host.append(stack);

  const lit = marks.map((list) => new Highlight(...list.map(([el, x, y]) => textRange(el, x, y)).filter(Boolean)));
  CSS.highlights.set('diff-del', lit[0]);
  CSS.highlights.set('diff-ins', lit[1]);
  // Comments go under a line of the version there is now.
  const rowOf = (line) => {
    for (;;) {
      const at = page.querySelector(`.line + .line[data-n="${line}"]`);
      if (at) return at.closest('.row');
      const more = [...page.querySelectorAll('.change-more')].find((b) => b.rows.some(([, j]) => j === line - 1));
      if (!more) return null;
      more.click();
    }
  };
  const notes = {
    ready: Promise.resolve(),
    lines: () => b,
    put(line, endLine, el) {
      let last = null;
      for (let n = line; n <= endLine; n++) {
        const row = rowOf(n);
        row?.lastElementChild.classList.add('commented');
        row?.lastElementChild.style.setProperty('--agent', el.style.getPropertyValue('--agent'));
        last = row || last;
      }
      while (last?.nextElementSibling?.matches('.comments')) last = last.nextElementSibling;
      last ? last.after(el) : page.prepend(el);
    },
    top: (el) => page.prepend(el),
    clear() {
      page.querySelectorAll('.commented').forEach((el) => el.classList.remove('commented'));
      page.querySelectorAll('.comments').forEach((el) => el.remove());
    },
    linesOf(range) {
      const lineOf = (node) => Number((node.nodeType === 1 ? node : node.parentElement).closest('.line + .line')?.dataset.n) || null;
      const a = lineOf(range.startContainer), z = lineOf(range.endContainer);
      return a && z && { line: a, endLine: Math.max(a, z) };
    },
    go: (line) => rowOf(line)?.scrollIntoView({ block: 'center' }),
  };
  page.addEventListener('click', (e) => {
    const line = e.target.closest('.line + .line');
    if (line?.dataset.n && getSelection().isCollapsed && e.clientX < line.querySelector('code').getBoundingClientRect().left) commentOn({ line: Number(line.dataset.n), endLine: Number(line.dataset.n) });
  });
  return {
    changes: true, notes,
    cleanup: () => ['diff-del', 'diff-ins'].forEach((name, i) => CSS.highlights.get(name) === lit[i] && CSS.highlights.delete(name)),
  };
}
