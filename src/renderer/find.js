// Find in the open document (Ctrl+F). Matches are marked with the CSS Custom Highlight
// API, so the document's own markup is never touched, and searching works the same over
// Word pages, PDF text layers, slides, sheets and text.
const finder = { ranges: [], index: -1 };

function openFind() {
  if (!state.path || state.kind === 'media') return;
  if (editActive()) return window.api.editDo('find', $('find-input').value).then(() => window.api.editShow(state.path, true));
  const bar = $('find-bar');
  bar.hidden = false;
  $('find-input').focus();
  $('find-input').select();
  // PDF pages get their text layer as they scroll near; find needs all of them.
  Promise.resolve(state.view?.ensureText?.()).then(runFind);
}

function closeFind() {
  if (web.path) window.api.webFind('');
  $('find-bar').hidden = true;
  CSS.highlights.delete('find');
  CSS.highlights.delete('find-current');
  finder.ranges = [];
  finder.index = -1;
}

const findOpen = () => !$('find-bar').hidden;

// Every match, as Ranges. The text of the page is read as one string, so a word split
// across PDF text spans or Word runs still matches.
function findRanges(query) {
  const nodes = [];
  const starts = [];
  let text = '';
  const walker = document.createTreeWalker(docEl, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement.closest('.stamp, style, script, .stage') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    nodes.push(n);
    starts.push(text.length);
    text += n.data;
  }
  const at = (pos) => {
    let lo = 0, hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= pos) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };
  const ranges = [];
  // Not toLowerCase on both: some letters get longer in lower case (İ), shifting every
  // match after them.
  const needle = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
  for (const m of text.matchAll(needle)) {
    if (ranges.length >= 5000) break;
    const i = m.index, end = i + m[0].length;
    const a = at(i), b = at(end - 1);
    const r = new Range();
    r.setStart(nodes[a], i - starts[a]);
    r.setEnd(nodes[b], end - starts[b]);
    ranges.push(r);
  }
  return ranges;
}

function runFind() {
  if (!findOpen()) return;
  const query = $('find-input').value;
  if (webShown()) {
    $('find-count').textContent = '';
    return window.api.webFind(query, true, false);
  }
  finder.ranges = query ? findRanges(query) : [];
  CSS.highlights.set('find', new Highlight(...finder.ranges));
  // Start at the first match on or below what's in view.
  const top = viewer.getBoundingClientRect().top;
  // Asking where a match is lays out the block of text it's in, so blocks above the view are passed over whole.
  const above = (r) => r.startContainer.parentElement.closest('.text-block')?.getBoundingClientRect().bottom < top;
  const next = finder.ranges.findIndex((r) => !above(r) && r.getBoundingClientRect().bottom >= top);
  finder.index = finder.ranges.length ? Math.max(0, next) : -1;
  showMatch();
}

function stepFind(delta) {
  if (webShown()) return window.api.webFind($('find-input').value, delta > 0, true);
  if (!finder.ranges.length) return;
  finder.index = (finder.index + delta + finder.ranges.length) % finder.ranges.length;
  showMatch();
}

function showMatch() {
  const n = finder.ranges.length;
  const query = $('find-input').value;
  $('find-count').textContent = !query ? '' : n ? `${finder.index + 1} of ${n}${n >= 5000 ? '+' : ''}` : 'No matches';
  $('find-bar').classList.toggle('none', Boolean(query) && !n);
  const r = finder.ranges[finder.index];
  if (!r) return CSS.highlights.delete('find-current');
  CSS.highlights.set('find-current', new Highlight(r));
  state.view?.settle?.(r.startContainer);
  const box = r.getBoundingClientRect();
  const view = viewer.getBoundingClientRect();
  if (box.top < view.top + 40 || box.bottom > view.bottom - 20) viewer.scrollTop += box.top - view.top - view.height / 3;
  if (box.left < view.left || box.right > view.right) viewer.scrollLeft += box.left - view.left - view.width / 3;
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
