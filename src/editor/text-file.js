// Text files as bytes: reading one keeps what's needed to write it back the same, so saving
// one changed word changes one word. test/text-file.test.js checks it.

// Windows-1252, which older Windows programs write. Every byte has a letter, so it goes both ways.
const WESTERN = new TextDecoder('windows-1252').decode(Uint8Array.from({ length: 256 }, (_v, i) => i));
const toWestern = new Map([...WESTERN].map((c, i) => [c, i]));

const BOMS = [['utf-8', [0xef, 0xbb, 0xbf]], ['utf-16le', [0xff, 0xfe]], ['utf-16be', [0xfe, 0xff]]];
const NAMES = { 'utf-8': 'UTF-8', 'utf-16le': 'UTF-16', 'utf-16be': 'UTF-16', western: 'Windows-1252' };

function decode(bytes) {
  const [encoding, mark] = BOMS.find(([, b]) => b.every((x, i) => bytes[i] === x)) || [null, []];
  const body = bytes.subarray(mark.length);
  let as = encoding || 'utf-8', text;
  try {
    text = new TextDecoder(as, { fatal: true, ignoreBOM: true }).decode(body);
  } catch {
    if (encoding) return null;
    as = 'western';
    text = [...body].map((b) => WESTERN[b]).join('');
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
  if (encoding === 'western') {
    const codes = [...text].map((c) => toWestern.get(c));
    if (codes.includes(undefined)) return null;
    body = Buffer.from(codes);
  } else if (encoding === 'utf-8') body = Buffer.from(text, 'utf8');
  else {
    body = Buffer.from(text, 'utf16le');
    if (encoding === 'utf-16be') body.swap16();
  }
  return bom ? Buffer.concat([Buffer.from(BOMS.find(([e]) => e === encoding)[1]), body]) : body;
}

const describe = ({ encoding, eol }) => `${NAMES[encoding]}  ${eol === 'mixed' ? 'Mixed line endings' : eol}`;

module.exports = { decode, encode, describe };
