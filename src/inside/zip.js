// Reading a zip: what's in it, and one file out of it. Only the parts that takes are read, so a
// large one opens at once. Nothing in it is trusted. test/zip.test.js checks it.
const fs = require('fs');
const { Transform } = require('stream');
const { pipeline } = require('stream/promises');
const zlib = require('zlib');

const MAX_FILES = 20000, MAX_LIST = 64 * 1024 * 1024, MAX_OUT = 1024 ** 3;
// The letters above ASCII of the first PCs, which names are in unless they say they're UTF-8.
const OLD = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u00a0';
const DAMAGED = 'This zip file is damaged, or not a zip file.';

function nameOf(bytes, utf8) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { if (utf8) return bytes.toString('utf8'); }
  return [...bytes].map((b) => (b < 128 ? String.fromCharCode(b) : OLD[b - 128])).join('');  // many programs write UTF-8 and don't say so
}

async function readAt(file, at, length) {
  const { bytesRead, buffer } = await file.read(Buffer.alloc(length), 0, length, at);
  return buffer.subarray(0, bytesRead);
}

// The files in it: [{ name, size, packed, method, locked, crc, at }], and whether that's all.
async function listZip(path) {
  const file = await fs.promises.open(path);
  try {
    const { size } = await file.stat();
    const tail = await readAt(file, Math.max(0, size - 65557), Math.min(size, 65557));
    const end = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
    if (end < 0 || end + 22 > tail.length) throw new Error(DAMAGED);
    let count = tail.readUInt16LE(end + 10), length = tail.readUInt32LE(end + 12), start = tail.readUInt32LE(end + 16);
    if (count === 0xffff || length === 0xffffffff || start === 0xffffffff) {
      // Larger than a zip could be at first: the numbers are elsewhere.
      const to = end >= 20 && tail.readUInt32LE(end - 20) === 0x07064b50 ? Number(tail.readBigUInt64LE(end - 12)) : -1;
      const more = to >= 0 && to + 56 <= size ? await readAt(file, to, 56) : Buffer.alloc(0);
      if (more.length < 56 || more.readUInt32LE(0) !== 0x06064b50) throw new Error(DAMAGED);
      [count, length, start] = [32, 40, 48].map((n) => Number(more.readBigUInt64LE(n)));
    }
    if (start + length > size || length > MAX_LIST) throw new Error(DAMAGED);
    const list = await readAt(file, start, length), files = [];
    let n = 0;
    for (let i = 0; n < count && files.length < MAX_FILES; n++) {
      if (i + 46 > list.length || list.readUInt32LE(i) !== 0x02014b50) throw new Error(DAMAGED);
      const flags = list.readUInt16LE(i + 8), [names, extras, notes] = [28, 30, 32].map((o) => list.readUInt16LE(i + o));
      const entry = { name: nameOf(list.subarray(i + 46, i + 46 + names), flags & 0x800).replaceAll('\\', '/'), method: list.readUInt16LE(i + 10), locked: Boolean(flags & 1), crc: list.readUInt32LE(i + 16), packed: list.readUInt32LE(i + 20), size: list.readUInt32LE(i + 24), at: list.readUInt32LE(i + 42) };
      const extra = list.subarray(i + 46 + names, i + 46 + names + extras);
      for (let e = 0; e + 4 <= extra.length; e += 4 + extra.readUInt16LE(e + 2)) {
        if (extra.readUInt16LE(e) !== 1) continue;
        let o = e + 4;
        for (const key of ['size', 'packed', 'at']) if (entry[key] === 0xffffffff && o + 8 <= extra.length) { entry[key] = Number(extra.readBigUInt64LE(o)); o += 8; }
      }
      i += 46 + names + extras + notes;
      if (!entry.name.endsWith('/')) files.push(entry);
    }
    return { files, whole: n === count };
  } finally {
    await file.close();
  }
}

// Writes one of its files to a path that's free. It's checked as it comes out, and never larger than it said.
async function takeOut(path, entry, to) {
  if (entry.locked) throw new Error('This file is locked with a password, which Paperview can\'t open.');
  if (entry.size > MAX_OUT) throw new Error('This file is too large to open from inside a zip.');
  if (![0, 8].includes(entry.method)) throw new Error('This file is packed in a way Paperview can\'t read.');
  const file = await fs.promises.open(path);
  let start;
  try {
    const head = await readAt(file, entry.at, 30);
    if (head.length < 30 || head.readUInt32LE(0) !== 0x04034b50) throw new Error(DAMAGED);
    start = entry.at + 30 + head.readUInt16LE(26) + head.readUInt16LE(28);
  } finally {
    await file.close();
  }
  let size = 0, crc = 0;
  const check = new Transform({
    transform(part, _encoding, done) {
      size += part.length;
      crc = zlib.crc32(part, crc);
      done(size > entry.size ? new Error(DAMAGED) : null, part);
    },
    flush: (done) => done(size === entry.size && crc === entry.crc ? null : new Error(DAMAGED)),
  });
  try {
    if (!entry.packed) return await pipeline([], check, fs.createWriteStream(to, { flags: 'wx' }));
    await pipeline(fs.createReadStream(path, { start, end: start + entry.packed - 1 }), ...(entry.method ? [zlib.createInflateRaw()] : []), check, fs.createWriteStream(to, { flags: 'wx' }));
  } catch (e) {
    await fs.promises.rm(to, { force: true });
    throw e.code?.startsWith?.('Z_') ? new Error(DAMAGED) : e;
  }
}

module.exports = { listZip, takeOut };
