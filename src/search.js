// Searching inside files (Ctrl+O, then "Search inside files"): the text of Word documents,
// slides, spreadsheets and text files, read straight from the file. PDFs are searched by
// the page, which has PDF.js. Kept in plain Node so test/search.test.js can check it.
const fs = require('fs/promises');
const { promisify } = require('util');
const zlib = require('zlib');
const JSZip = require('jszip');
const { wordsPattern } = require('./renderer/languages.js');
const { extOf, kindOf, looksBinary, decodeText, showLimit } = require('./renderer/file-types.js');
const { inWsl, holdingInWsl } = require('./wsl.js');

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) =>
  e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : entities[e] ?? m);

// The text of the elements named tag, a line for each block that ends at blockEnd. Names go without what's before the
// colon, which can differ. A tab or a new line parts words. Other text isn't shown: what was deleted, field codes, places.
const blocks = (xml, tag, blockEnd) => decode(xml.replace(new RegExp(`</(?:\\w+:)?${blockEnd}>`, 'g'), '$&\u0001')
  .replace(new RegExp(`<((?:\\w+:)?${tag})(?:\\s[^<>]*)?>([^<]*)</\\1>|<(?:\\w+:)?(tab|br|cr)\\b[^<>]*>|<[^<>]+>|[^<\\u0001]+`, 'g'), (_m, _name, t, gap) => t ?? (gap ? ' ' : '')))
  .split('\u0001').map((s) => s.trim()).filter(Boolean).join('\n');

const byNumber = (a, b) => Number(/(\d+)\.xml$/.exec(a)?.[1]) - Number(/(\d+)\.xml$/.exec(b)?.[1]);

// The text of a file, a line per paragraph, slide line or cell; null for kinds that have none
// to read here.
const inflate = promisify(zlib.inflateRaw), MAX_UNPACKED = 200 * 1024 * 1024;
const PLAIN = ['txt', 'md', 'markdown', 'html', 'htm', 'csv', 'tsv', 'svg'];
async function textOf(file) {
  const ext = extOf(file);
  if (PLAIN.includes(ext)) return decodeText(await fs.readFile(file));
  if (kindOf(file) === 'other') {
    if ((await fs.stat(file)).size > showLimit(file)) return null;
    const b = await fs.readFile(file);
    return looksBinary(b) ? null : decodeText(b);
  }
  if (!['docx', 'pptx', 'xlsx', 'xlsm', 'ods'].includes(ext)) return null;
  const zip = await JSZip.loadAsync(await fs.readFile(file));
  // Aside from the window's own work, and never more than a real file holds: a few hundred bytes can unpack to any size.
  let room = MAX_UNPACKED;
  const read = async (name) => {
    const { compressedContent, compression } = zip.file(name)?._data || {};
    if (!compressedContent) return '';
    const bytes = compression.magic === '\x08\x00' ? await inflate(compressedContent, { maxOutputLength: room }) : compressedContent;
    if ((room -= bytes.length) <= 0) throw new Error('Too large to search.');
    return new TextDecoder().decode(bytes);
  };
  if (ext === 'docx') {
    const parts = Object.keys(zip.files).filter((n) => /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/.test(n));
    return (await Promise.all(parts.map(read))).map((x) => blocks(x, 't', 'p')).join('\n');
  }
  if (ext === 'pptx') {
    const slides = Object.keys(zip.files).filter((n) => /^ppt\/(slides|notesSlides)\/\w+\d+\.xml$/.test(n)).sort(byNumber);
    return (await Promise.all(slides.map(read))).map((x) => blocks(x, 't', 'p')).join('\n');
  }
  if (ext === 'ods') {
    // A paragraph's text can be in parts, each with a look of its own.
    const plain = (await read('content.xml')).replace(/<text:(?:s|tab|line-break)\b[^<>]*>/g, ' ').replace(/<(?!\/?text:p[\s>])[^<>]+>/g, '');
    return blocks(plain, 'p', 'p');
  }
  const sheets = Object.keys(zip.files).filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort(byNumber);
  const shared = blocks(await read('xl/sharedStrings.xml'), 't', 'si');
  // A cell with shared text holds only its number in that list.
  const inline = (await Promise.all(sheets.map(read))).map((x) => blocks(x.replace(/(<(?:\w+:)?c\s[^<>]*?\bt="s"[^<>]*>)\s*<((?:\w+:)?v)>[^<]*<\/\2>/g, '$1'), '[tv]', 'c')).join('\n');
  return shared + '\n' + inline;
}

// Lines of text that hold the query, ignoring case, with a little either side.
function matches(text, query, max = 3) {
  const out = [];
  // The whole text at once, as ripgrep does: lines matter only around a match, and most files have none.
  const wanted = new RegExp(wordsPattern(query), 'gi');
  let line = 1, counted = 0;
  for (let m; out.length < max && (m = wanted.exec(text));) {
    const at = m.index, start = text.lastIndexOf('\n', at) + 1, after = at + m[0].length;
    let end = text.indexOf('\n', after);
    if (end < 0) end = text.length;
    for (let n; (n = text.indexOf('\n', counted)) >= 0 && n < at; counted = n + 1) line++;
    const from = Math.max(start, at - 50);
    out.push({ line, before: (from > start ? '…' : '') + text.slice(from, at).trimStart(), match: m[0], after: text.slice(after, Math.min(end, after + 70)).replace(/\r$/, '') });
    wanted.lastIndex = end + 1;  // one for each line
  }
  return out;
}

// Text is kept per file and its time, so the next search over a folder is quick: up to a
// limit, and until nobody has searched for a while.
const KEPT_FOR = 3 * 60 * 1000;
const kept = { texts: new Map(), chars: 0, limit: 60e6, search: 0, timer: 0 };  // least recently used first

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

// The files worth opening. Of those in WSL that are plain text, only the ones Linux finds it in:
// through the bridge, opening each takes thousands of times longer than looking inside it.
async function worthOpening(files, query) {
  // Linux looks for the letters as they are, in Unicode.
  if (/[^\x00-\x7f]/.test(query)) return files;
  const there = new Map();  // distribution -> its files
  for (const f of files) {
    const where = (PLAIN.includes(extOf(f)) || kindOf(f) === 'other') && inWsl(f);
    if (where) there.has(where.distro) ? there.get(where.distro).push(f) : there.set(where.distro, [f]);
  }
  const without = new Set();
  await Promise.all([...there.values()].map(async (some) => {
    if (some.length < 20) return;  // asking takes longer
    const holding = await holdingInWsl(some, query).catch(() => null);
    if (holding) for (const f of some) if (!holding.has(f)) without.add(f);
  }));
  return without.size ? files.filter((f) => !without.has(f)) : files;
}

// Each file with lines that hold the query, in the order given. Stops after maxFiles hits.
async function search(files, query, { maxFiles = 200, allowed = async () => true } = {}) {
  const found = [];
  const id = ++kept.search;
  clearTimeout(kept.timer);
  files = await worthOpening(files, query);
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
