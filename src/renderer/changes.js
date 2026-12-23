// What changed in the Git repository you're in since its last commit: a count beside the
// folder's name, the changed files in place of the file list, and each file with what it was
// before. It only looks; src/git.js asks Git.

const changes = {
  on: false,     // the changed files show in place of the file list
  repo: null,    // { root, branch, head, files: [{ path, kind }] }, kind: new, edited or deleted
  place: null,   // the folder last asked about
  alone: null,   // an edited document whose earlier version was closed
  seq: 0,
  at: 0,
};

const changeOf = (path) => (changes.on && changes.repo?.files.find((f) => f.path === path)) || null;
const isDeleted = (path) => changeOf(path)?.kind === 'deleted';
const DIFFED = new Set(['text', 'html', 'other']);

// Follows where the user is: the folder browsed, or the open file's. again: ask Git once
// more, since files may have changed meanwhile.
async function followChanges(again = false) {
  const place = browsing() ? cards.dir : state.path ? dirName(state.path) : listDir();
  if (!again && place === changes.place) return;
  changes.place = place;
  const seq = ++changes.seq;
  const r = place ? await window.api.gitChanges(place, again ? null : changes.repo?.root) : null;
  if (seq !== changes.seq || r?.same) return;
  changes.at = Date.now();
  const was = changes.repo;
  changes.repo = r;
  if (!r && changes.on) return showChanges(false);
  drawChanges();
  if (!changes.on || !state.path || editActive()) return;
  // A commit, or a change taken back, makes the open file's comparison out of date.
  const before = was?.files.find((f) => f.path === state.path)?.kind, now = changeOf(state.path)?.kind;
  if (was?.root === r.root && (was.head !== r.head || before !== now) && (before || now) && !state.stamps.length) {
    if (before === 'deleted' && !now) closeFile();
    else openPath(state.path, true);
  }
}

function drawChanges() {
  const { on, repo } = changes;
  const n = repo?.files.length || 0;
  const button = $('btn-changes');
  button.hidden = !n && !on;
  button.setAttribute('aria-pressed', on);
  button.textContent = n === 1 ? '1 change' : `${n.toLocaleString()} changes`;
  button.title = on ? 'Back to all files' : 'What changed since the last commit';
  document.body.classList.toggle('changes', on);
  if (!on || !repo) return;
  const name = baseName(repo.root);
  $('changes-repo').textContent = repo.branch ? `${name}, ${repo.branch}` : name;
  $('changes-repo').title = repo.root;
  $('changes-none').hidden = n > 0;
  const list = $('changes-list');
  const focused = list.contains(document.activeElement) && document.activeElement.dataset.path;
  const top = $('changes-view').scrollTop;
  list.replaceChildren(...repo.files.map((f) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.path = f.path;
    b.dataset.kind = f.kind;
    b.title = f.path;
    b.innerHTML = `${icon(iconOf(f.path))}<span class="name"></span><span class="where"></span><span class="kind"></span>`;
    b.querySelector('.name').textContent = baseName(f.path);
    b.querySelector('.where').textContent = dirName(f.path).slice(trimSep(repo.root).length + 1).replaceAll('\\', '/');
    b.querySelector('.kind').textContent = f.kind === 'edited' ? '' : f.kind;
    return b;
  }));
  $('changes-view').scrollTop = top;
  markChange();
  if (focused) rowOf(focused)?.focus();
}

const rowOf = (path) => [...$('changes-list').children].find((b) => b.dataset.path === path);

// The open file's row.
function markChange() {
  if (!changes.on) return;
  for (const b of $('changes-list').children) {
    const here = !browsing() && b.dataset.path === state.path;
    if (here && !b.classList.contains('current')) b.scrollIntoView({ block: 'nearest' });
    b.classList.toggle('current', here);
  }
}

// Swaps the file list for the changed files, or back. The open file shows what changed in
// it, or itself again; if it hasn't changed, the first one that did opens.
async function showChanges(on) {
  if (on === changes.on || (on && !changes.repo)) return;
  const deleted = isDeleted(state.path);
  const had = changeOf(state.path);
  changes.on = on;
  changes.alone = null;
  drawChanges();
  if (!on) {
    if (deleted) closeFile();
    else if (had && !editActive()) await openPath(state.path, true);
    renderList();
    return;
  }
  const { files } = changes.repo;
  if (editActive() || state.stamps.length) return;
  if (changeOf(state.path)) await openPath(state.path, true);
  else if (files.length) await openPath(files[0].path);
}

$('btn-changes').onclick = () => showChanges(!changes.on);
$('changes-list').onclick = (e) => {
  const path = e.target.closest('button')?.dataset.path;
  if (path && path !== state.path) openPath(path);
  else if (path && browsing()) leaveFolder();
};
$('changes-list').onkeydown = (e) => {
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (!step || e.ctrlKey || e.altKey) return;
  e.preventDefault();
  e.stopPropagation();
  const next = document.activeElement[step > 0 ? 'nextElementSibling' : 'previousElementSibling'];
  next?.focus();
  if (next && !e.repeat) next.click();
};
$('changes-list').onkeyup = (e) => {
  if (e.key.startsWith('Arrow') && document.activeElement.dataset.path !== state.path) document.activeElement.click();
};

// Files change while the user is elsewhere, so coming back asks again.
window.api.onWindowFocus(() => { if (changes.repo && Date.now() - changes.at > 2000) followChanges(true); });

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
  return {
    changes: true,
    cleanup: () => ['diff-del', 'diff-ins'].forEach((name, i) => CSS.highlights.get(name) === lit[i] && CSS.highlights.delete(name)),
  };
}
