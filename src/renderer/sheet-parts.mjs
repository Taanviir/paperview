// The parts of an .xlsx or .ods, as SheetJS takes them, for it to read only the first rows of. Handed the whole file, it
// unpacks every row, more slowly than the browser does, and goes through all of them several times.

const LARGE = 1 << 20;  // a list of texts smaller than this isn't worth cutting
const MOST = 4e8;       // text longer than this doesn't fit in a string

const unpack = async (packed) => new Uint8Array(await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());

// The files in a zip: { name, packed, method, size }. Throws for what this can't read, such as one over 4 GB.
function entries(zip) {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  let end = zip.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('not a zip');
  const count = view.getUint16(end + 10, true), found = [];
  let at = view.getUint32(end + 16, true);
  if (count === 0xffff || at === 0xffffffff) throw new Error('a zip of another kind');
  for (let i = 0; i < count; i++) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error('a damaged zip');
    const flags = view.getUint16(at + 8, true), method = view.getUint16(at + 10, true), packed = view.getUint32(at + 20, true), size = view.getUint32(at + 24, true);
    const name = view.getUint16(at + 28, true), local = view.getUint32(at + 42, true);
    if (flags & 0x2041 || ![0, 8].includes(method) || size > MOST) throw new Error('a zip of another kind');
    const from = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    if (from + packed > zip.length) throw new Error('a damaged zip');
    found.push({ name: new TextDecoder().decode(zip.subarray(at + 46, at + 46 + name)), packed: zip.subarray(from, from + packed), method, size });
    at += 46 + name + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return found;
}

// A sheet's XML without the rows past the one numbered last. What comes after the rows, such as merged cells, stays.
export function firstRows(xml, last) {
  let at = xml.indexOf('<sheetData'), row = 0;
  const end = xml.lastIndexOf('</sheetData>');
  if (at < 0 || end < 0) return xml;
  while ((at = xml.indexOf('<row', at + 1)) >= 0 && at < end) {
    if (!/[\s>/]/.test(xml[at + 4])) continue;
    row = Number(/\sr=["'](\d+)["']/.exec(xml.slice(at, xml.indexOf('>', at)))?.[1]) || row + 1;
    if (row > last) return xml.slice(0, at) + xml.slice(end);
  }
  return xml;
}

// The workbook's list of texts with only those these sheets ask for, each still in its place. All of it, if that isn't certain.
export function textsFor(list, sheets) {
  const wanted = new Set();
  for (const xml of sheets) {
    const asked = [...xml.matchAll(/<c\s[^>]*?\bt=["']s["'][^>]*>\s*<v>(\d+)<\/v>/g)];
    if (!xml.includes('<sheetData') || asked.length !== (xml.match(/\bt=["']s["']/g) || []).length) return list;
    for (const [, n] of asked) wanted.add(Number(n));
  }
  const end = list.lastIndexOf('</sst>');
  let at = list.indexOf('<si'), last = -1;
  if (at < 0 || end < 0) return list;
  for (const n of wanted) last = Math.max(last, n);
  const kept = [list.slice(0, at)];
  for (let n = 0; n <= last; n++) {
    if (at < 0 || !/[\s>/]/.test(list[at + 3])) return list;
    const next = list.indexOf('<si', at + 1);
    kept.push(wanted.has(n) ? list.slice(at, next < 0 ? end : next) : '<si><t/></si>');
    at = next;
  }
  return kept.join('') + list.slice(end);
}

// rows: how many of each sheet are wanted, or Infinity.
export async function partsOf(zip, rows) {
  const SHEET = /^\/?xl\/worksheets\/[^/]+\.xml$/i, TEXTS = /^\/?xl\/sharedStrings\.xml$/i;
  const files = await Promise.all(entries(zip).filter((e) => !e.name.endsWith('/')).map(async ({ name, packed, method, size }) => {
    if (/\/(media|printerSettings)\//i.test(name)) return { name, content: new Uint8Array() };
    const content = method ? await unpack(packed) : packed;
    if (content.length !== size) throw new Error('a damaged zip');
    return { name, content };
  }));
  if (rows !== Infinity) {
    const sheets = files.filter((f) => SHEET.test(f.name)), texts = files.find((f) => TEXTS.test(f.name));
    const read = (f) => new TextDecoder().decode(f.content), write = (f, xml) => (f.content = new TextEncoder().encode(xml));
    const cut = sheets.map((f) => {
      const all = read(f), xml = firstRows(all, rows);
      if (xml !== all) write(f, xml);
      return xml;
    });
    if (texts?.content.length > LARGE) write(texts, textsFor(read(texts), cut));
  }
  return { FullPaths: files.map((f) => f.name), FileIndex: files.map((f) => ({ ...f, name: f.name.split('/').pop(), type: 2, size: f.content.length })) };
}
