// Searching inside files (Ctrl+P, then "Search inside files"): the text of Word documents,
// slides, spreadsheets and text files, read straight from the file. PDFs are searched by
// the page, which has PDF.js. Kept in plain Node so test/search.test.js can check it.
const fs = require('fs/promises');
const path = require('path');
const JSZip = require('jszip');
const { kindOf, looksBinary, OTHER_LIMIT } = require('./renderer/file-types.js');

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) =>
  e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : entities[e] ?? m);

// The text of the elements named tag, a line for each block that ends at blockEnd.
const blocks = (xml, tag, blockEnd) => decode(xml.replace(new RegExp(`</${blockEnd}>`, 'g'), '\u0001')
  .replace(new RegExp(`<${tag}(?:\\s[^>]*)?>([^<]*)</${tag}>|<[^>]+>`, 'g'), (_m, t) => t ?? ''))
  .split('\u0001').map((s) => s.trim()).filter(Boolean).join('\n');

const byNumber = (a, b) => Number(/(\d+)\.xml$/.exec(a)?.[1]) - Number(/(\d+)\.xml$/.exec(b)?.[1]);

// The text of a file, a line per paragraph, slide line or cell; null for kinds that have none
// to read here.
async function textOf(file) {
  const ext = path.extname(file).slice(1).toLowerCase();
  if (['txt', 'md', 'markdown', 'html', 'htm', 'csv', 'tsv', 'svg'].includes(ext)) {
    const b = await fs.readFile(file);
    if (b[0] === 0xff && b[1] === 0xfe) return b.subarray(2).toString('utf16le');
    return b.toString('utf8');
  }
  if (kindOf(file) === 'other') {
    if ((await fs.stat(file)).size > OTHER_LIMIT) return null;
    const b = await fs.readFile(file);
    return looksBinary(b) ? null : b.toString('utf8');
  }
  if (!['docx', 'pptx', 'xlsx', 'xlsm', 'ods'].includes(ext)) return null;
  const zip = await JSZip.loadAsync(await fs.readFile(file));
  const read = (name) => zip.file(name)?.async('string') ?? '';
  if (ext === 'docx') {
    const parts = Object.keys(zip.files).filter((n) => /^word\/(document|header\d*|footer\d*|footnotes)\.xml$/.test(n));
    return (await Promise.all(parts.map(read))).map((x) => blocks(x, 'w:t', 'w:p')).join('\n');
  }
  if (ext === 'pptx') {
    const slides = Object.keys(zip.files).filter((n) => /^ppt\/(slides|notesSlides)\/\w+\d+\.xml$/.test(n)).sort(byNumber);
    return (await Promise.all(slides.map(read))).map((x) => blocks(x, 'a:t', 'a:p')).join('\n');
  }
  if (ext === 'ods') return blocks(await read('content.xml'), 'text:p', 'text:p');
  const sheets = Object.keys(zip.files).filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort(byNumber);
  const shared = blocks(await read('xl/sharedStrings.xml'), 't', 'si');
  const inline = (await Promise.all(sheets.map(read))).map((x) => blocks(x, 't', 'c') + '\n' + blocks(x, 'v', 'c')).join('\n');
  return shared + '\n' + inline;
}

// Lines of text that hold the query, ignoring case, with a little either side.
function matches(text, query, max = 3) {
  const q = query.toLowerCase();
  const out = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length && out.length < max; i++) {
    const at = lines[i].toLowerCase().indexOf(q);
    if (at < 0) continue;
    const from = Math.max(0, at - 50);
    out.push({ line: i + 1, before: (from ? '…' : '') + lines[i].slice(from, at).trimStart(), match: lines[i].substr(at, q.length), after: lines[i].slice(at + q.length, at + q.length + 70) });
  }
  return out;
}

// Text is kept per file and its time, so the next search over a folder is quick: up to a
// limit, and until nobody has searched for a while.
const KEPT_CHARS = 60e6;
const KEPT_FOR = 3 * 60 * 1000;
const kept = { texts: new Map(), chars: 0, limit: KEPT_CHARS, search: 0, timer: 0 };  // least recently used first

function forget(file) {
  kept.chars -= kept.texts.get(file)?.size || 0;
  kept.texts.delete(file);
}

// Past the limit, text from earlier searches goes first. What this search kept stays, or a
// folder over the limit would push out all of it just before it's needed again.
function keep(file, entry, search) {
  forget(file);
  entry.size = (entry.text?.length || 0) + 200;
  while (kept.chars + entry.size > kept.limit) {
    const [oldest, { used }] = kept.texts.entries().next().value || [null, { used: search }];
    if (used >= search) return;
    forget(oldest);
  }
  entry.used = search;
  kept.texts.set(file, entry);
  kept.chars += entry.size;
}

function forgetAll() {
  clearTimeout(kept.timer);
  kept.texts.clear();
  kept.chars = 0;
}

async function cachedText(file, search) {
  const st = await fs.stat(file).catch(() => null);
  if (!st || st.size > 30 * 1024 * 1024) return null;
  let entry = kept.texts.get(file);
  if (entry?.time !== st.mtimeMs) entry = { time: st.mtimeMs, text: await textOf(file).catch(() => null) };
  keep(file, entry, search);
  return entry.text;
}

// Each file with lines that hold the query, in the order given. Stops after maxFiles hits.
async function search(files, query, { maxFiles = 200, allowed = async () => true } = {}) {
  const found = [];
  const id = ++kept.search;
  clearTimeout(kept.timer);
  let next = 0;
  const work = async () => {
    while (next < files.length && found.length < maxFiles) {
      const i = next++;
      if (!(await allowed(files[i]))) continue;
      const text = await cachedText(files[i], id);
      const lines = text && matches(text, query);
      if (lines?.length) found.push({ i, path: files[i], lines });
    }
  };
  await Promise.all(Array.from({ length: 12 }, work));
  if (id === kept.search) kept.timer = setTimeout(forgetAll, KEPT_FOR).unref();
  return found.sort((a, b) => a.i - b.i).map(({ path, lines }) => ({ path, lines }));
}

module.exports = { search, textOf, matches, kept, forgetAll };
