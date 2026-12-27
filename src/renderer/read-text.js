// What Read aloud reads: the text on the page as sentences, each knowing where it stands so
// it can be highlighted. Leaves out what nobody wants to hear, like page numbers.

// Text put together from pieces of the page. Runs of spaces and line ends count as one space.
class Passage {
  constructor() {
    this.text = '';
    this.spaced = true;  // nothing yet, or a space last: looking in a long text each time is slow
    this.runs = [];  // { at, node, from }: from here on in text, the letters are node's
  }

  add(node, from = 0, to = node.data.length) {
    let joined = false;
    for (let i = from; i < to; i++) {
      let c = node.data[i];
      if (/[\u00ad\u200b-\u200f\u2060\ufeff]/.test(c)) { joined = false; continue; }
      if (/\s/.test(c)) {
        if (this.spaced) { joined = false; continue; }
        c = ' ';
      }
      if (!joined) this.runs.push({ at: this.text.length, node, from: i });
      joined = true;
      this.spaced = c === ' ';
      this.text += c;
    }
  }

  space() {
    if (this.spaced) return;
    const { at, node, from } = this.runs.at(-1);
    const past = from + this.text.length - at;
    this.text += ' ';
    this.spaced = true;
    if (past >= node.data.length) this.runs.push({ at: this.text.length - 1, node, from: past - 1 });
  }

  // A word split over two lines, put back together.
  dropHyphen() {
    this.text = this.text.replace(/- ?$/, '');
    this.spaced = false;
    while (this.runs.at(-1)?.at >= this.text.length) this.runs.pop();
  }

  range(from, to) {
    const place = (at) => {
      const run = this.runs[lastUpTo(this.runs, at, (r) => r.at)];
      return [run.node, run.from + at - run.at];
    };
    const r = new Range();
    const [end, last] = place(to - 1);
    r.setStart(...place(from));
    r.setEnd(end, Math.min(end.data.length, last + 1));
    return r;
  }
}

const sentenceEnds = new Intl.Segmenter('en', { granularity: 'sentence' });
// "Fig. 3" and "J. Smith" don't end a sentence, though the browser thinks so.
const GOES_ON = /(?:^|[\s(])(?:e\.g|i\.e|vs|cf|Dr|Mr|Mrs|Ms|Prof|St|Figs?|Eqs?|No|Vol|pp?|approx|Sec|Ch|[A-Z])\. ?$/;
const LONGEST = 300;  // letters; a longer sentence is made in parts, or its start takes too long

function sentencesIn(passage) {
  const parts = [];
  let open = false;
  for (const { index, segment } of sentenceEnds.segment(passage.text)) {
    if (open) parts.at(-1)[1] = index + segment.length;
    else parts.push([index, index + segment.length]);
    open = GOES_ON.test(segment);
  }
  const out = [];
  for (let [from, to] of parts) {
    while (from < to) {
      let end = to;
      if (to - from > LONGEST) {
        const text = passage.text.slice(from, from + LONGEST);
        const cut = Math.max(...[...text.matchAll(/[,;:—)] /g)].map((m) => m.index + 2), 0) || text.lastIndexOf(' ') + 1 || LONGEST;
        end = from + cut;
      }
      const text = passage.text.slice(from, end);
      const lead = text.length - text.trimStart().length, start = from + lead;
      if (/[\p{L}\p{N}]/u.test(text)) out.push({ passage, text: text.trim(), from: start, range: passage.range(start, start + text.trim().length), last: false });
      from = end;
    }
  }
  if (out.length) out.at(-1).last = true;
  return out;
}

// The part of a text node inside the selection, or all of it without one.
function chosenPart(node, within) {
  if (!within) return [0, node.data.length];
  if (!within.intersectsNode(node)) return null;
  return [node === within.startContainer ? within.startOffset : 0, node === within.endContainer ? within.endOffset : node.data.length];
}

// Word and Markdown: each paragraph, heading, list item and table cell on its own.
function readBlocks(root, within, skip) {
  const out = [];
  let block = null;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode: (n) => (n.nodeType === 1 && n.matches(skip) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.nodeType === 1) {
      if (n.tagName === 'BR') out.at(-1)?.space();
      continue;
    }
    const part = chosenPart(n, within);
    if (!part) continue;
    const mine = n.parentElement.closest('p, li, h1, h2, h3, h4, h5, h6, td, th, dt, dd, blockquote, section, article, div');
    if (mine !== block) {
      if (!n.data.trim()) continue;
      out.push(new Passage());
      block = mine;
    }
    out.at(-1).add(n, ...part);
  }
  return out;
}

// Plain text: a blank line ends a paragraph, and so does a line end that wasn't just put in
// to keep the lines short.
function readLines(root, within) {
  const lines = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let block = null;
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const part = chosenPart(n, within);
    if (!part) continue;
    const mine = n.parentElement.closest('p, pre');
    let at = part[0];
    n.data.slice(...part).split('\n').forEach((text, i) => {
      if (i || !lines.length || mine !== block) lines.push({ text: '', pieces: [] });
      block = mine;
      lines.at(-1).text += text;
      lines.at(-1).pieces.push([n, at, at + text.length]);
      at += text.length + 1;
    });
  }
  const out = [];
  let long = false;
  for (const { text, pieces } of lines) {
    if (!text.trim() || !long || /^\s*([-*•#>]|\d+[.)])\s/.test(text)) out.push(new Passage());
    else out.at(-1).space();
    for (const piece of pieces) out.at(-1).add(...piece);
    long = text.trim().length >= 50;
  }
  return out;
}

// ---------- PDF ----------

// A PDF only says where each piece of text is. Its text layer has a <br> after each line.
function pdfLines(page, within) {
  const lines = [];
  const box = page.getBoundingClientRect(), scale = scaleOf(page);
  let line = null;
  const walker = document.createTreeWalker(page.querySelector('.textLayer') || page, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.nodeType === 1) {
      if (n.tagName === 'BR') line = null;
      continue;
    }
    const part = chosenPart(n, within);
    if (!part || !n.parentElement.closest('.textLayer')) continue;
    if (!line) lines.push(line = { pieces: [], text: '', top: Infinity, bottom: 0, left: Infinity, right: 0, code: true });
    line.pieces.push([n, ...part]);
    line.text += n.data.slice(...part);
    if (!n.data.trim()) continue;
    line.code &&= n.parentElement.style.fontFamily.includes('monospace');
    const r = n.parentElement.getBoundingClientRect();
    line.top = Math.min(line.top, (r.top - box.top) / scale);
    line.bottom = Math.max(line.bottom, (r.bottom - box.top) / scale);
    line.left = Math.min(line.left, (r.left - box.left) / scale);
    line.right = Math.max(line.right, (r.right - box.left) / scale);
  }
  return lines.filter((l) => l.text.trim()).map((l) => ({ ...l, height: l.bottom - l.top, page: page.offsetHeight }));
}

const PAGE_NUMBER = /^[\s\W_]*(page\s*)?(\d{1,4}|[ivxlc]{1,7})(\s*(of|\/)\s*\d{1,4})?[\s\W_]*$/i;
const DOTS = /(\s*[.·…]){4,}\s*[\divxlc]*\s*$/i;  // "Foreword . . . . . 3"
const atEdge = (l) => l.bottom < l.page * 0.12 || l.top > l.page * 0.88;
// The same but for its numbers, as a header is from page to page.
const likeness = (l) => l.text.replace(/\d+/g, '#').replace(/\s+/g, ' ').trim();

function readPdf(all, within) {
  const pagesOfLines = all.map((p) => pdfLines(p, within));
  const seen = new Map();
  for (const lines of pagesOfLines) for (const key of new Set(lines.filter(atEdge).map(likeness))) seen.set(key, (seen.get(key) || 0) + 1);
  const every = pagesOfLines.flat();
  const typed = every.filter((l) => l.code).length > every.length / 2;  // all in a typewriter's letters, so not code
  const unwanted = (l) => (l.code && !typed) || (atEdge(l) && (PAGE_NUMBER.test(l.text) || seen.get(likeness(l)) > 1));
  const out = [];
  let before = null, width = 0;
  for (const lines of pagesOfLines) {
    const kept = within ? lines : lines.filter((l) => !unwanted(l));
    width = Math.max(...kept.map((l) => l.right), 0);
    kept.forEach((l, i) => {
      const dots = DOTS.exec(l.text);
      const ended = before && /[.!?:]["”’)]?\s*$/.test(before.text);
      let fresh = !before || before.dots || dots || /^\s*([•▪◦‣–-]|\(?\d+[.)])\s/.test(l.text) || Math.abs(before.height - l.height) > 0.25 * Math.max(before.height, l.height);
      if (!fresh && (i === 0 || l.top < before.top - before.height)) fresh = ended || !/^\s*[\p{Ll}\d(]/u.test(l.text);  // the next page or column
      else if (!fresh) fresh = l.top - before.bottom > 0.8 * Math.min(before.height, l.height) || (ended && before.right < width * 0.85);
      if (fresh) out.push(new Passage());
      else if (/\p{L}-\s*$/u.test(before.text) && /^\s*\p{Ll}/u.test(l.text)) out.at(-1).dropHyphen();
      else out.at(-1).space();
      let left = dots ? dots.index : Infinity;
      for (const [node, from, to] of l.pieces) {
        if (left > 0) out.at(-1).add(node, from, Math.min(to, from + left));
        left -= to - from;
      }
      before = { ...l, dots };
    });
  }
  return out;
}

// Every sentence of the open file, or of the selection when there is one.
function sentencesToRead(within) {
  const passages = state.kind === 'pdf' ? readPdf(pages(), within)
    : state.kind === 'docx' ? readBlocks(docEl, within, 'style, script, header, footer, svg, .stamp')
      : docEl.querySelector('.markdown') ? readBlocks(docEl, within, 'style, script, pre, svg, .front-matter, .diagram-error, .stamp')
        : readLines(docEl, within);
  return passages.flatMap(sentencesIn);
}
