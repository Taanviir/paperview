// Text files as bytes: reading one keeps what's needed to write it back the same, so saving
// one changed word changes one word. test/text-file.test.js checks it.

const { guessEncoding } = require('../renderer/languages.js');

// Windows-1252, which older Windows programs write, is 'western'. Every byte has a letter, so it goes both ways.
const nameOf = (encoding) => (encoding === 'western' ? 'windows-1252' : encoding);
// The bytes for each letter of an older encoding: one, or two of which the first is above 0x80.
const tables = new Map();
function lettersOf(encoding) {
  if (tables.has(encoding)) return tables.get(encoding);
  const letters = new Map(), decoder = new TextDecoder(nameOf(encoding), { fatal: true });
  const add = (...bytes) => {
    let c;
    try { c = decoder.decode(Uint8Array.from(bytes)); } catch { return; }
    if ([...c].length === 1 && !letters.has(c)) letters.set(c, bytes);
  };
  for (let a = 0; a < 256; a++) add(a);
  if (!/^w/.test(encoding)) for (let a = 0x81; a < 0xff; a++) for (let b = 0x40; b < 0xff; b++) add(a, b);
  tables.set(encoding, letters);
  return letters;
}

const BOMS = [['utf-8', [0xef, 0xbb, 0xbf]], ['utf-16le', [0xff, 0xfe]], ['utf-16be', [0xfe, 0xff]]];
const NAMES = { 'utf-8': 'UTF-8', 'utf-16le': 'UTF-16', 'utf-16be': 'UTF-16', western: 'Windows-1252', 'windows-1256': 'Arabic (Windows-1256)', 'windows-1255': 'Hebrew (Windows-1255)', 'windows-1251': 'Cyrillic (Windows-1251)', gb18030: 'Chinese (GBK)', big5: 'Chinese (Big5)', shift_jis: 'Japanese (Shift JIS)', 'euc-jp': 'Japanese (EUC)', 'euc-kr': 'Korean (EUC)' };

function decode(bytes) {
  const [encoding, mark] = BOMS.find(([, b]) => b.every((x, i) => bytes[i] === x)) || [null, []];
  const body = bytes.subarray(mark.length);
  let as = encoding || 'utf-8', text;
  try {
    text = new TextDecoder(as, { fatal: true, ignoreBOM: true }).decode(body);
  } catch {
    if (encoding) return null;
    as = guessEncoding(body);
    text = new TextDecoder(as).decode(body);
    if (as === 'windows-1252') as = 'western';
  }
  // Lines all end the same way, or it's 'mixed': then the text keeps its \r as they are.
  const crlf = text.split('\r\n').length - 1, lf = text.split('\n').length - 1, cr = text.split('\r').length - 1;
  const eol = !cr ? 'LF' : crlf === lf && crlf === cr ? 'CRLF' : 'mixed';
  return { text: eol === 'CRLF' ? text.replaceAll('\r\n', '\n') : text, format: { encoding: as, bom: mark.length > 0, eol } };
}

// The bytes for text in a file's format, or null if its encoding has no such letters.
function encode(text, { encoding, bom, eol }) {
  if (eol === 'CRLF') text = text.replaceAll('\n', '\r\n');
  let body;
  if (!encoding.startsWith('utf-')) {
    const letters = lettersOf(encoding), codes = [...text].map((c) => letters.get(c));
    if (codes.includes(undefined)) return null;
    body = Buffer.from(codes.flat());
  } else if (encoding === 'utf-8') body = Buffer.from(text, 'utf8');
  else {
    body = Buffer.from(text, 'utf16le');
    if (encoding === 'utf-16be') body.swap16();
  }
  return bom ? Buffer.concat([Buffer.from(BOMS.find(([e]) => e === encoding)[1]), body]) : body;
}

const describe = ({ encoding, eol }) => `${NAMES[encoding]}  ${eol === 'mixed' ? 'Mixed line endings' : eol}`;

module.exports = { decode, encode, describe, NAMES };
