// Writes ../unidata.blood, what `voice` has to know of Unicode, from Node's own copy.
// node gen/unicode.mjs
import fs from 'node:fs';
const has = (p) => { const r = new RegExp(p, 'u'); return (s) => r.test(s); };
const [L, Lu, Ll, Nd, Nl, No, M, space, lower, upper, title, alphabetic, ends, extend, mc, format, brackets] =
  ['\\p{L}', '\\p{Lu}', '\\p{Ll}', '\\p{Nd}', '\\p{Nl}', '\\p{No}', '\\p{M}', '\\p{White_Space}', '\\p{Lowercase}', '\\p{Uppercase}', '\\p{Lt}', '\\p{Alphabetic}', '\\p{Sentence_Terminal}', '\\p{Grapheme_Extend}', '\\p{Mc}', '\\p{Cf}', '[\\p{Ps}\\p{Pe}\\p{Pi}\\p{Pf}]'].map(has);
const among = (...ranges) => (c) => ranges.some((r) => (Array.isArray(r) ? c >= r[0] && c <= r[1] : c === r));
const georgian = among([0x10d0, 0x10fa], [0x10fd, 0x10ff]), goesOn = among(0x2c, 0x2d, 0x3a, 0x3b, 0x37e, 0x55d, 0x60c, 0x60d, 0x7f8, 0x1802, 0x1808, 0x2013, 0x2014, 0x3001, 0xfe10, 0xfe11, 0xfe13, 0xfe14, 0xfe31, 0xfe32, 0xfe50, 0xfe51, 0xfe54, 0xfe55, 0xfe58, 0xfe63, 0xff0c, 0xff0d, 0xff1a, 0xff1b, 0xff64);
const quotes = among(0x22, 0x27, [0x275b, 0x2760], 0x2e00, 0x2e01, [0x2e06, 0x2e08], 0x2e0b, [0x1f676, 0x1f678]), counted = among([0x600, 0x605], 0x66b, 0x66c, 0x6dd, 0x890, 0x891, 0x8e2, 0x19da, 0x110bd, 0x110cd);

// The classes of UAX #29's sentence rules, in the order `Part` has them.
function part(s, c) {
  if (c === 13) return 1;
  if (c === 10) return 2;
  if (among(0x85, 0x2028, 0x2029)(c)) return 3;
  if (extend(s) || mc(s) || c === 0x200c || c === 0x200d) return 4;
  if (counted(c)) return 9;
  if (format(s)) return 5;
  if (space(s)) return 6;
  if (among(0x2e, 0x2024, 0xfe52, 0xff0e)(c)) return 10;
  if (ends(s)) return 12;
  if (goesOn(c)) return 11;
  if (lower(s) && !georgian(c)) return 7;
  if ((upper(s) || title(s)) && !among([0x1c90, 0x1cbf])(c)) return 8;
  if (alphabetic(s) || c === 0x5f3) return 14;
  if (Nd(s)) return 9;
  if ((brackets(s) || quotes(c)) && c !== 0x5f3) return 13;
  return 0;
}

const values = [], runs = [];
let last = -1, n = 0;
const all = [];
for (let c = 0; c < 0x110000; c++) if (c < 0xd800 || c > 0xdfff) all.push(c);
for (let c = 0; c < 0x110000; c++) {
  let v = 0;
  if (c < 0xd800 || c > 0xdfff) {
    const s = String.fromCodePoint(c);
    v = (L(s) ? 1 : 0) | (Lu(s) ? 2 : 0) | (Ll(s) ? 4 : 0) | (Nd(s) ? 8 : 0) | (Nl(s) ? 16 : 0) | (No(s) ? 32 : 0) | (M(s) ? 64 : 0) | (part(s, c) << 8);
  }
  if (v !== last) { runs.push([v, 1]); last = v; } else runs.at(-1)[1]++;
}
const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const kinds = [...new Set(runs.map(([v]) => v))];
if (kinds.length > letters.length) throw new Error('too many kinds');
const table = runs.map(([v, n]) => letters[kinds.indexOf(v)] + (n > 1 ? n : '')).join('');

// Letters and marks in several pieces. Only those that have to do with what the word lists have:
// letters of a few alphabets, digits, and signs that have a name.
const apart = [];
for (const c of all) {
  const s = String.fromCodePoint(c), d = s.normalize('NFKD');
  if (d === s || (c >= 0xac00 && c <= 0xd7a3)) continue;
  if (!/[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Hebrew}0-9.,:;!?%&+@/'()=°–—‘’“”\-\u2044]/u.test(d)) continue;
  apart.push([s, d, s.normalize('NFD') !== s && s.normalize('NFC') === s]);
}
const upperOdd = all.filter((c) => [...String.fromCodePoint(c).toUpperCase()].length > 1).map((c) => String.fromCodePoint(c));

// Escaped where an editor could not show it.
const safe = (s) => [...s].map((c) => { const p = c.codePointAt(0); return p < 0x7f && p > 0x1f && c !== '"' && c !== '\\' && c !== '$' ? c : `\\u{${p.toString(16)}}`; }).join('');
fs.writeFileSync(new URL('../unidata.blood', import.meta.url), `/// Made by gen/unicode.mjs from Unicode ${process.versions.unicode}.
namespace voice

/// What the letters of \`KIND_RUNS\` stand for: bits as in \`unicode.blood\`, and 256 times the class
/// in the rules for the ends of sentences.
priv const KINDS: [u16; ${kinds.length}] = [${kinds.join(', ')}]

/// The kinds of all characters in order, each with how many there are of it when more than one.
priv const KIND_COUNT: u64 = ${runs.length}
priv const KIND_RUNS: str = "${table}"

/// Characters and what they are made of, up to a space. A \`+\` before one says that its pieces are
/// put together again to make it.
priv const APART: str = "${apart.map(([s, d, back]) => (back ? '+' : '-') + safe(s) + safe(d).replaceAll(' ', '\\u{1}')).join(' ')}"

/// Characters that several take the place of in capitals.
priv const LONG_CAPITALS: str = "${safe(upperOdd.join(''))}"
`);
console.log(runs.length, kinds.length, table.length, apart.length, apart.filter((a) => a[2]).length, upperOdd.length);
