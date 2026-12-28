// Find in the open document (Ctrl+F). Matches are marked with the CSS Custom Highlight
// API, so the document's own markup is never touched, and searching works the same over
// Word pages, PDF text layers, slides, sheets and text.
// run: goes up with each search, so one that waited for text can tell it's no longer wanted.
const finder = { ranges: [], index: -1, parts: null, run: 0 };

function openFind() {
  if (!state.path || state.kind === 'media') return;
  if (editActive()) return window.api.editDo('find', $('find-input').value).then(() => window.api.editShow(state.path, true));
  const bar = $('find-bar');
  bar.hidden = false;
  document.body.classList.add('finding');
  $('find-input').focus();
  $('find-input').select();
  findAgain();
}

function closeFind() {
  if (web.path) window.api.webFind('');
  $('find-bar').hidden = true;
  document.body.classList.remove('finding');
  CSS.highlights.delete('find');
  CSS.highlights.delete('find-current');
  finder.ranges = [];
  finder.index = -1;
  finder.parts = null;
  finder.run++;
}

const findOpen = () => !$('find-bar').hidden;

const MAX_MATCHES = 5000;
// Not toLowerCase on both: some letters get longer in lower case (İ), shifting every match
// after them.
function* findIn(text, query) {
  const needle = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
  let n = 0;
  for (const m of text.matchAll(needle)) {
    if (n++ >= MAX_MATCHES) return;
    yield [m.index, m.index + m[0].length];
  }
}

// The last of these places, in order, that isn't past pos. at: gives an item's place.
function lastUpTo(list, pos, at = (x) => x) {
  let lo = 0, hi = list.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (at(list[mid]) <= pos) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

// The text under some elements as one string, so a word split across PDF text spans or Word
// runs still matches, and ranges for places in it. A cell or paragraph and the next stay apart, as in
// a sheet's own text (textOf in draw-sheet.js).
function textUnder(...elements) {
  const nodes = [], starts = [];
  let text = '', block = null;
  for (const el of elements) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement.closest('.stamp, style, script, .stage, .pv-column-head, .sheet-empty, .pv-sheet th') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.data) continue;
      const its = n.parentElement.closest('td, th, p');
      if (text && its !== block) text += '\n';
      block = its;
      nodes.push(n);
      starts.push(text.length);
      text += n.data;
    }
  }
  const range = (from, to) => {
    const a = lastUpTo(starts, from), b = lastUpTo(starts, to - 1);
    const r = new Range();
    r.setStart(nodes[a], from - starts[a]);
    r.setEnd(nodes[b], to - starts[b]);
    return r;
  };
  return { text, range };
}

// Every match, as Ranges.
function findRanges(query) {
  const { text, range } = textUnder(docEl);
  return Array.from(findIn(text, query), ([from, to]) => range(from, to));
}

// In a PDF or a spreadsheet, matches are found in the text alone, and get their Range once
// their page, or block of rows, has its text in place. finder.parts: { starts, places }: where each part's text starts in
// the whole, and where each match is.
const textOfLayer = new WeakMap();
const inParts = () => Boolean(state.view?.texts) && !compare;

function rangeOf(k) {
  if (finder.ranges[k] || !finder.parts) return finder.ranges[k];
  const { starts, places } = finder.parts, [from, to] = places[k];
  const first = lastUpTo(starts, from), last = lastUpTo(starts, to - 1);
  const layers = [];
  for (let p = first; p <= last; p++) layers.push(state.view.layerOf(p));
  if (!layers.every(Boolean)) return;
  let under = first === last && textOfLayer.get(layers[0]);
  if (!under) under = textUnder(...layers);
  if (first === last) textOfLayer.set(layers[0], under);
  if (to - starts[first] <= under.text.length) return (finder.ranges[k] = under.range(from - starts[first], to - starts[first]));
}

// The matches on a page or in a block, which are in order.
function* matchesOn(page) {
  const { starts, places } = finder.parts;
  const end = starts[page + 1] ?? Infinity;
  for (let k = places.findIndex(([, to]) => to > starts[page]); k >= 0 && k < places.length && places[k][0] < end; k++) yield k;
}

// A page or a block got its text in place.
function findOnPage(page) {
  if (!finder.parts || !inParts()) return;
  const lit = CSS.highlights.get('find');
  for (const k of matchesOn(page)) {
    const r = rangeOf(k);
    if (r) lit.add(r);
  }
}

async function runPartsFind(query) {
  const { view } = state, run = finder.run;
  const texts = await busy(view.texts());
  if (run !== finder.run || view !== state.view || !findOpen()) return;
  let at = 0;
  const starts = texts.map((t) => (at += t.length) - t.length);
  finder.parts = { starts, places: query ? [...findIn(texts.join(''), query)] : [] };
  const { places } = finder.parts;
  finder.ranges = new Array(places.length);
  CSS.highlights.set('find', new Highlight());
  const parts = view.parts();
  parts.forEach((_p, i) => view.layerOf(i) && findOnPage(i));
  // Start at the first match on or below what's in view.
  const top = viewer.getBoundingClientRect().top;
  const page = Math.max(0, parts.findIndex((p) => p.getBoundingClientRect().bottom >= top));
  await view.layOut(page);
  if (run !== finder.run) return;
  let next = places.findIndex(([, to]) => to > starts[page]);
  for (const k of matchesOn(page)) {
    next = k;
    if (rangeOf(k)?.getBoundingClientRect().bottom >= top) break;
    next = k + 1 < places.length ? k + 1 : 0;
  }
  finder.index = places.length ? Math.max(0, next) : -1;
  await showMatch();
}

// Looks again in the open file, once its text can be read.
const findAgain = () => (inParts() ? runFind() : Promise.resolve(state.view?.ensureText?.()).then(runFind));

// Returns a promise where the text is read first.
function runFind() {
  if (!findOpen()) return;
  const query = $('find-input').value;
  finder.run++;
  finder.parts = null;
  if (webShown()) {
    $('find-count').textContent = '';
    return window.api.webFind(query, true, false);
  }
  if (inParts()) return runPartsFind(query);
  finder.ranges = query ? findRanges(query) : [];
  CSS.highlights.set('find', new Highlight(...finder.ranges));
  // Start at the first match on or below what's in view.
  const top = viewer.getBoundingClientRect().top;
  // Asking where a match is lays out the block of text it's in, so blocks above the view are passed over whole.
  const above = (r) => r.startContainer.parentElement.closest('.text-block, .markdown-part')?.getBoundingClientRect().bottom < top;
  const next = finder.ranges.findIndex((r) => !above(r) && r.getBoundingClientRect().bottom >= top);
  finder.index = finder.ranges.length ? Math.max(0, next) : -1;
  showMatch();
}

function stepFind(delta) {
  if (webShown()) return window.api.webFind($('find-input').value, delta > 0, true);
  if (!finder.ranges.length) return;
  finder.index = (finder.index + delta + finder.ranges.length) % finder.ranges.length;
  return showMatch();
}

async function showMatch() {
  const n = finder.ranges.length, { index, run } = finder;
  const query = $('find-input').value;
  $('find-count').textContent = !query ? '' : n ? `${index + 1} of ${n}${n >= MAX_MATCHES ? '+' : ''}` : 'No matches';
  $('find-bar').classList.toggle('none', Boolean(query) && !n);
  if (index < 0) return CSS.highlights.delete('find-current');
  if (!rangeOf(index)) {
    const { starts, places } = finder.parts;
    for (let p = lastUpTo(starts, places[index][0]); p <= lastUpTo(starts, places[index][1] - 1); p++) await state.view?.layOut?.(p);
    if (run !== finder.run || index !== finder.index) return;
  }
  const r = rangeOf(index);
  if (!r) return CSS.highlights.delete('find-current');
  CSS.highlights.set('find-current', new Highlight(r));
  state.view?.settle?.(r.startContainer);
  if (scrollToMatch(r)) return;
  // Until it next draws, the browser can hold the height of before the parts were measured, and stop short of the place.
  await new Promise((go) => requestAnimationFrame(() => setTimeout(go)));
  if (run === finder.run && index === finder.index) scrollToMatch(r);
}

// Whether it was in view already.
function scrollToMatch(r) {
  const box = r.getBoundingClientRect();
  const view = viewer.getBoundingClientRect();
  const high = box.top < view.top + 40 || box.bottom > view.bottom - 20, wide = box.left < view.left || box.right > view.right;
  if (high) viewer.scrollTop += box.top - view.top - view.height / 3;
  if (wide) viewer.scrollLeft += box.left - view.left - view.width / 3;
  return !high && !wide;
}

$('find-input').addEventListener('input', runFind);
$('find-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') stepFind(e.shiftKey ? -1 : 1);
  else if (e.key === 'Escape') closeFind();
  else return;
  e.preventDefault();
  e.stopPropagation();
});
$('find-prev').onclick = () => stepFind(-1);
$('find-next').onclick = () => stepFind(1);
$('find-close').onclick = closeFind;
