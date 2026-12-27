// English text to the sounds the voice reads: which words there are, what part of speech
// each is, and how it's said. A JavaScript version of nano_frontend.py from
// huggingface.co/drmhse/nano-edge-tts-standalone, with only what reading needs. That file
// builds on misaki and Kokoro by hexgrad, and on spaCy's tokenizer and tagger. Licensed
// under Apache 2.0, like the original: www.apache.org/licenses/LICENSE-2.0

const isAlpha = (s) => /^\p{L}+$/u.test(s);
const isDigits = (s) => /^[0-9]+$/.test(s);
const lower = (s) => s.toLowerCase();
const upper = (s) => s.toUpperCase();
const fold = (s) => s.normalize('NFKD').replace(/\p{M}/gu, '');
const chars = (s) => Array.from(s);

// ---------- hashes, as spaCy makes them ----------

const M64 = (1n << 64n) - 1n;
const encoder = new TextEncoder();

function murmur(text) {
  const data = encoder.encode(text), m = 0xc6a4a7935bd1e995n, r = 47n;
  let h = (1n ^ (BigInt(data.length) * m)) & M64;
  const part = (from, to) => {
    let k = 0n;
    for (let i = to - 1; i >= from; i--) k = (k << 8n) | BigInt(data[i]);
    return k;
  };
  const whole = data.length - (data.length % 8);
  for (let i = 0; i < whole; i += 8) {
    let k = (part(i, i + 8) * m) & M64;
    k ^= k >> r;
    h = ((h ^ ((k * m) & M64)) * m) & M64;
  }
  if (whole < data.length) h = ((h ^ part(whole, data.length)) * m) & M64;
  h ^= h >> r;
  h = (h * m) & M64;
  return h ^ (h >> r);
}

// Four rows of a table from one key.
function buckets(key, seed, rows) {
  const mix = (h) => {
    h = ((h ^ (h >> 33n)) * 0xff51afd7ed558ccdn) & M64;
    h = ((h ^ (h >> 33n)) * 0xc4ceb9fe1a85ec53n) & M64;
    return h ^ (h >> 33n);
  };
  const s = BigInt(seed) ^ 8n;
  let a = (key * 0x87c37b91114253d5n) & M64;
  a = ((a << 31n) | (a >> 33n)) & M64;
  a = ((a * 0x4cf5ad432745937fn) & M64) ^ s;
  let b = s;
  a = (a + b) & M64;
  b = (b + a) & M64;
  a = mix(a);
  b = mix(b);
  a = (a + b) & M64;
  b = (b + a) & M64;
  return [a & 0xffffffffn, a >> 32n, b & 0xffffffffn, b >> 32n].map((h) => h % BigInt(rows));
}

// ---------- words ----------

// Python's way of writing a pattern, as JavaScript's.
function pattern(source, flags = 'u') {
  let out = '', inClass = false;
  source = source.replace('(?u)', '');
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === '\\') {
      const n = source[++i];
      if (n === 'U') { out += `\\u{${source.slice(i + 1, i + 9)}}`; i += 8; }
      else if (n === 'w') out += inClass ? '\\p{L}\\p{N}_' : '[\\p{L}\\p{N}_]';
      else if (/[a-zA-Z0-9^$\\.*+?()[\]{}|/]/.test(n) || (inClass && n === '-')) out += c + n;
      else out += n;
    } else {
      if (c === '[' && !inClass) inClass = true;
      else if (c === ']') inClass = false;
      out += c;
    }
  }
  return new RegExp(out, flags);
}

class Splitter {
  constructor(rules) {
    this.prefix = pattern(rules.prefix_search);
    this.suffix = pattern(rules.suffix_search);
    this.infix = pattern(rules.infix_finditer, 'gu');
    this.url = pattern(rules.url_match);
    this.specials = new Map(Object.entries(rules.exceptions));
    this.symbols = new Map(Object.entries(rules.symbols));
    this.baseNorms = new Map(Object.entries(rules.base_norms));
    this.norms = new Map(Object.entries(rules.lexeme_norm));
    // Exceptions that splitting takes apart ("a.m." and the like), by their first piece.
    this.rejoins = new Map();
    for (const key of this.specials.keys()) {
      const pieces = this.span(key, false).map((t) => t.text);
      if (pieces.length < 2) continue;
      if (!this.rejoins.has(pieces[0])) this.rejoins.set(pieces[0], []);
      this.rejoins.get(pieces[0]).push([pieces, key]);
    }
  }

  startOf(s) { const m = this.prefix.exec(s); return m ? m.index + m[0].length : 0; }
  endOf(s) { const m = this.suffix.exec(s); return m ? s.length - m.index : 0; }
  special(key) { return this.specials.get(key).map((e) => ({ text: e.orth, space: '', norm: e.norm })); }

  // One run without spaces, with what's stuck to its ends taken off.
  span(s, special = true) {
    const before = [], after = [], out = [];
    const piece = (text) => ({ text, space: '', norm: null });
    for (let last = -1; s && s.length !== last;) {
      if (special && this.specials.has(s)) break;
      last = s.length;
      const pre = this.startOf(s);
      if (pre && special && this.specials.has(s.slice(pre))) { before.push(s.slice(0, pre)); s = s.slice(pre); break; }
      const suf = this.endOf(s.slice(pre));
      if (suf && special && this.specials.has(s.slice(0, -suf))) { after.push(s.slice(-suf)); s = s.slice(0, -suf); break; }
      if (pre) before.push(s.slice(0, pre));
      if (suf) after.push(s.slice(-suf));
      s = s.slice(pre, s.length - suf);
    }
    if (s) {
      if (special && this.specials.has(s)) out.push(...this.special(s));
      else if (this.url.test(s)) out.push(piece(s));
      else {
        let start = 0;
        for (const m of s.matchAll(this.infix)) {
          if (m.index === 0) continue;
          if (m.index !== start) out.push(piece(s.slice(start, m.index)));
          if (m[0]) out.push(piece(m[0]));
          start = m.index + m[0].length;
        }
        if (start < s.length) out.push(piece(s.slice(start)));
      }
    }
    return [...before.map(piece), ...out, ...after.reverse().map(piece)];
  }

  rejoin(tokens) {
    const spans = [];
    tokens.forEach((t, i) => {
      for (const [pieces, key] of this.rejoins.get(t.text) || []) {
        const end = i + pieces.length;
        if (end > tokens.length || !pieces.every((p, j) => p === tokens[i + j].text)) continue;
        if (tokens.slice(i, end).map((x, j) => x.text + (i + j < end - 1 ? x.space : '')).join('') === key) spans.push([i, end, key]);
      }
    });
    if (!spans.length) return tokens;
    spans.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]) || a[0] - b[0]);
    const seen = new Set(), kept = new Map();
    for (const [a, b, key] of spans) {
      if (!seen.has(a) && !seen.has(b - 1)) kept.set(a, [b, key]);
      for (let j = a; j < b; j++) seen.add(j);
    }
    const out = [];
    for (let i = 0; i < tokens.length;) {
      if (!kept.has(i)) { out.push(tokens[i++]); continue; }
      const [b, key] = kept.get(i);
      out.push(...this.special(key));
      out.at(-1).space = tokens[b - 1].space;
      i = b;
    }
    return out;
  }

  // text has single spaces only, and none at its ends.
  split(text) {
    const out = [];
    for (const run of text.split(' ')) {
      out.push(...this.span(run));
      out.at(-1).space = ' ';
    }
    out.at(-1).space = '';
    return this.rejoin(out);
  }

  id(s) { const n = this.symbols.get(s); return n === undefined ? murmur(s) : BigInt(n); }
  norm(t) { return t.norm ?? this.baseNorms.get(t.text) ?? this.norms.get(String(murmur(t.text))) ?? lower(t.text); }
}

// Letters and digits as X, x and d, at most four of the same in a row.
function shape(text) {
  const all = chars(text);
  if (all.length >= 100) return 'LONG';
  let out = '', run = 0, last = '';
  for (const c of all) {
    const s = /\p{L}/u.test(c) ? (/\p{Lu}/u.test(c) ? 'X' : 'x') : /\p{Nd}/u.test(c) ? 'd' : c;
    run = s === last ? run + 1 : 1;
    last = s;
    if (run <= 4) out += s;
  }
  return out;
}

// What the tagger reads: six things about each word, each as four rows of a table.
function tagRows(splitter, meta, tokens) {
  const out = new BigInt64Array(tokens.length * 24);
  let at = 0;
  for (const t of tokens) {
    const all = chars(t.text);
    const keys = [splitter.norm(t), all[0], all.slice(-3).join(''), shape(t.text)].map((s) => splitter.id(s));
    keys.push(t.space ? 1n : 0n, /^\s+$/.test(t.text) ? 1n : 0n);
    keys.forEach((k, j) => { for (const row of buckets(k, meta.seeds[j], meta.rows[j])) out[at++] = row; });
  }
  return out;
}

// ---------- numbers ----------

const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const SCALES = ['', 'thousand', 'million', 'billion', 'trillion', 'quadrillion', 'quintillion'];
const ORDINAL_WORDS = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };

const under100 = (n) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : ''));
const under1000 = (n) => (n < 100 ? under100(n) : `${ONES[Math.floor(n / 100)]} hundred` + (n % 100 ? ` ${under100(n % 100)}` : ''));

// digits: a string, as numbers in text can be longer than JavaScript counts.
function cardinal(digits) {
  digits = String(digits).replace(/^0+(?=\d)/, '');
  if (digits === '0') return 'zero';
  if (digits.length > SCALES.length * 3) return chars(digits).map((d) => ONES[d]).join(' ');
  const groups = [];
  for (let end = digits.length, scale = 0; end > 0; end -= 3, scale++) {
    const n = Number(digits.slice(Math.max(0, end - 3), end));
    if (n) groups.unshift(under1000(n) + (scale ? ' ' + SCALES[scale] : ''));
  }
  return groups.join(', ');
}
const ordinal = (digits) => cardinal(digits).replace(/[a-z]+$/, (w) => ORDINAL_WORDS[w] || (w.endsWith('y') ? w.slice(0, -1) + 'ieth' : w + 'th'));
function year(digits) {
  const high = Number(digits.slice(0, 2)), low = Number(digits.slice(2));
  if (high === 0 || (high % 10 === 0 && low < 10)) return cardinal(digits);
  return `${cardinal(high)} ${low === 0 ? 'hundred' : low < 10 ? 'oh-' + cardinal(low) : cardinal(low)}`;
}
function decimal(s) {
  const [whole, frac = ''] = s.split('.');
  const kept = frac.replace(/0+$/, '');
  return cardinal(whole || '0') + (kept ? ' point ' + chars(kept).map((d) => ONES[d]).join(' ') : '');
}

// ---------- how a word is said ----------

const PRIMARY = 'ˈ', SECONDARY = 'ˌ';
const VOWELS = new Set('AIOQWYaiuæɑɒɔəɛɜɪʊʌᵻ');
const CONSONANTS = new Set('bdfhjklmnpstvwzðŋɡɹɾʃʒʤʧθ');
const DIPHTHONGS = new Set('AIOQWYʤʧ');
const US_TAUS = new Set('AIOWYiuæɑəɛɪɹʊʌ');
const PUNCTS = new Set(';:,.!?—…"“”');
const PAUSES = new Set(';:,.!?—…');
const JUNK = new Set("',-._‘’/");
const PUNCT_TAGS = new Set(['.', ',', '-LRB-', '-RRB-', '``', '""', "''", ':', '$', '#', 'NFP']);
const PUNCT_SOUNDS = { '-LRB-': '(', '-RRB-': ')', '``': '“', '""': '”', "''": '”' };
const CURRENCIES = { $: ['dollar', 'cent'], '£': ['pound', 'pence'], '€': ['euro', 'cent'] };
const ORDINALS = ['st', 'nd', 'rd', 'th'];
const ADDRESS_WORDS = { '.': 'dot', '/': 'slash' };
const SYMBOLS = { '%': 'percent', '&': 'and', '+': 'plus', '@': 'at' };
const has = (o, k) => Object.hasOwn(o, k);
const everyIn = (s, set) => chars(s).every((c) => set.has(c));

function stressed(ps, stress) {
  if (stress === null || ps === null) return ps;
  const marked = ps.includes(PRIMARY) || ps.includes(SECONDARY);
  // The mark goes right before the first vowel.
  const mark = (m) => {
    const all = chars(ps), i = all.findIndex((c) => VOWELS.has(c));
    return i < 0 ? ps : [...all.slice(0, i), m, ...all.slice(i)].join('');
  };
  if (stress < -1) return ps.replaceAll(PRIMARY, '').replaceAll(SECONDARY, '');
  if (stress === -1 || ((stress === 0 || stress === -0.5) && ps.includes(PRIMARY))) return ps.replaceAll(SECONDARY, '').replaceAll(PRIMARY, SECONDARY);
  if ([0, 0.5, 1].includes(stress) && !marked) return mark(SECONDARY);
  if (stress >= 1 && !ps.includes(PRIMARY) && ps.includes(SECONDARY)) return ps.replaceAll(SECONDARY, PRIMARY);
  if (stress > 1 && !marked) return mark(PRIMARY);
  return ps;
}

const kindOfTag = (tag) => (!tag ? tag : tag.startsWith('VB') ? 'VERB' : tag.startsWith('NN') ? 'NOUN' : /^(ADV|RB)/.test(tag) ? 'ADV' : /^(ADJ|JJ)/.test(tag) ? 'ADJ' : tag);

class Lexicon {
  // lines: which list ("g" checked by people, "s" not), the word, and how it's said, or
  // how for each part of speech as JSON.
  constructor(lines, british) {
    this.british = british;
    this.gold = new Map();
    this.silver = new Map();
    for (const line of lines.split('\n')) {
      const [list, word, said] = line.split('\t');
      if (said) (list === 'g' ? this.gold : this.silver).set(word, said[0] === '{' ? JSON.parse(said) : said);
    }
  }

  // A word listed in lower case counts with a capital too, and the other way round.
  find(list, word) {
    const found = list.get(word);
    if (found !== undefined || word.length < 2) return found;
    const low = lower(word), cap = upper(low[0]) + low.slice(1);
    return low === cap ? undefined : word === cap ? list.get(low) : word === low ? list.get(cap) : undefined;
  }
  isGold(word) { return this.find(this.gold, word) !== undefined; }
  isListed(word) { return this.isGold(word) || this.find(this.silver, word) !== undefined; }

  // Letter by letter.
  spelled(word) {
    const all = chars(word).filter(isAlpha).map((c) => this.find(this.gold, upper(c)));
    if (all.includes(undefined)) return null;
    const ps = stressed(all.join(''), 0), i = ps.lastIndexOf(SECONDARY);
    return i < 0 ? ps : ps.slice(0, i) + PRIMARY + ps.slice(i + 1);
  }

  special(word, tag, stress, ctx) {
    const low = lower(word);
    if (tag === 'ADD' && has(ADDRESS_WORDS, word)) return this.lookup(ADDRESS_WORDS[word], null, -0.5, ctx);
    if (has(SYMBOLS, word)) return this.lookup(SYMBOLS[word], null, null, ctx);
    if (word.replace(/^\.+|\.+$/g, '').includes('.') && isAlpha(word.replaceAll('.', '')) && word.split('.').every((p) => p.length < 3)) return this.spelled(word);
    if (word === 'a' || word === 'A') return tag === 'DT' ? 'ɐ' : 'ˈA';
    if (['am', 'Am', 'AM'].includes(word)) {
      if (tag.startsWith('NN')) return this.spelled(word);
      return ctx.vowel === null || word !== 'am' || stress > 0 ? this.find(this.gold, 'am') : 'ɐm';
    }
    if (['an', 'An', 'AN'].includes(word)) return word === 'AN' && tag.startsWith('NN') ? this.spelled(word) : 'ɐn';
    if (word === 'I' && tag === 'PRP') return 'ˌI';
    if (['by', 'By', 'BY'].includes(word) && kindOfTag(tag) === 'ADV') return 'bˈI';
    if (word === 'to' || word === 'To' || (word === 'TO' && ['TO', 'IN'].includes(tag))) return ctx.vowel === null ? this.find(this.gold, 'to') : ctx.vowel ? 'tʊ' : 'tə';
    if (word === 'in' || word === 'In' || (word === 'IN' && tag !== 'NNP')) return (ctx.vowel === null || tag !== 'IN' ? PRIMARY : '') + 'ɪn';
    if (word === 'the' || word === 'The' || (word === 'THE' && tag === 'DT')) return ctx.vowel ? 'ði' : 'ðə';
    if (tag === 'IN' && /^vs\.?$/.test(low)) return this.lookup('versus', null, null, ctx);
    if (['used', 'Used', 'USED'].includes(word)) return this.find(this.gold, 'used')[['VBD', 'JJ'].includes(tag) && ctx.to ? 'VBD' : 'DEFAULT'];
    return null;
  }

  knows(word) {
    if (this.isListed(word) || has(SYMBOLS, word)) return true;
    if (!/^[A-Za-z]+$/.test(word)) return false;
    if (word.length === 1) return true;
    if (word === upper(word) && this.isGold(lower(word))) return true;
    return word.slice(1) === upper(word.slice(1));
  }

  lookup(word, tag, stress, ctx) {
    let name = false;
    if (word === upper(word) && !this.isGold(word)) {
      word = lower(word);
      name = tag === 'NNP';
    }
    let ps = this.find(this.gold, word) ?? (name ? null : this.find(this.silver, word) ?? null);
    if (ps && typeof ps === 'object') {
      if (ctx && ctx.vowel === null && has(ps, 'None')) tag = 'None';
      else if (!has(ps, tag)) tag = kindOfTag(tag);
      ps = has(ps, tag) ? ps[tag] : ps.DEFAULT;
    }
    if (ps === null || (name && !ps.includes(PRIMARY))) {
      const letters = this.spelled(word);
      if (letters !== null) return letters;
    }
    return stressed(ps, stress);
  }

  withS(stem) {
    if (!stem) return null;
    const end = stem.at(-1);
    return stem + ('ptkfθ'.includes(end) ? 's' : 'szʃʒʧʤ'.includes(end) ? (this.british ? 'ɪ' : 'ᵻ') + 'z' : 'z');
  }
  withEd(stem) {
    if (!stem) return null;
    const end = stem.at(-1);
    if ('pkfθʃsʧ'.includes(end)) return stem + 't';
    if (end === 'd') return stem + (this.british ? 'ɪ' : 'ᵻ') + 'd';
    if (end !== 't') return stem + 'd';
    if (this.british || stem.length < 2) return stem + 'ɪd';
    return US_TAUS.has(stem.at(-2)) ? stem.slice(0, -1) + 'ɾᵻd' : stem + 'ᵻd';
  }
  withIng(stem) {
    if (!stem || (this.british && 'əː'.includes(stem.at(-1)))) return null;
    return !this.british && stem.length > 1 && stem.at(-1) === 't' && US_TAUS.has(stem.at(-2)) ? stem.slice(0, -1) + 'ɾɪŋ' : stem + 'ɪŋ';
  }

  stemS(word, tag, stress, ctx) {
    if (word.length < 3 || !word.endsWith('s')) return null;
    const stem = !word.endsWith('ss') && this.knows(word.slice(0, -1)) ? word.slice(0, -1)
      : (word.endsWith("'s") || (word.length > 4 && word.endsWith('es') && !word.endsWith('ies'))) && this.knows(word.slice(0, -2)) ? word.slice(0, -2)
        : word.length > 4 && word.endsWith('ies') && this.knows(word.slice(0, -3) + 'y') ? word.slice(0, -3) + 'y' : null;
    return stem && this.withS(this.lookup(stem, tag, stress, ctx));
  }
  stemEd(word, tag, stress, ctx) {
    if (word.length < 4 || !word.endsWith('d')) return null;
    const stem = !word.endsWith('dd') && this.knows(word.slice(0, -1)) ? word.slice(0, -1)
      : word.length > 4 && word.endsWith('ed') && !word.endsWith('eed') && this.knows(word.slice(0, -2)) ? word.slice(0, -2) : null;
    return stem && this.withEd(this.lookup(stem, tag, stress, ctx));
  }
  stemIng(word, tag, stress, ctx) {
    if (word.length < 5 || !word.endsWith('ing')) return null;
    const stem = word.length > 5 && this.knows(word.slice(0, -3)) ? word.slice(0, -3)
      : this.knows(word.slice(0, -3) + 'e') ? word.slice(0, -3) + 'e'
        : word.length > 5 && /([bcdgklmnprstvxz])\1ing$|cking$/.test(word) && this.knows(word.slice(0, -4)) ? word.slice(0, -4) : null;
    return stem && this.withIng(this.lookup(stem, tag, stress, ctx));
  }

  word(word, tag, stress, ctx) {
    const special = this.special(word, tag, stress, ctx);
    if (special !== null) return special;
    const low = lower(word);
    if (word.length > 1 && isAlpha(word.replaceAll("'", '')) && word !== low && (tag !== 'NNP' || word.length > 7) && !this.isListed(word)
      && (word === upper(word) || word.slice(1) === lower(word.slice(1)))
      && (this.isListed(low) || this.stemS(low, tag, stress, ctx) || this.stemEd(low, tag, stress, ctx) || this.stemIng(low, tag, stress, ctx))) word = low;
    if (this.knows(word)) return this.lookup(word, tag, stress, ctx);
    if (word.endsWith("s'") && this.knows(word.slice(0, -2) + "'s")) return this.lookup(word.slice(0, -2) + "'s", tag, stress, ctx);
    if (word.endsWith("'") && this.knows(word.slice(0, -1))) return this.lookup(word.slice(0, -1), tag, stress, ctx);
    return this.stemS(word, tag, stress, ctx) ?? this.stemEd(word, tag, stress, ctx) ?? this.stemIng(word, tag, stress ?? 0.5, ctx);
  }

  // Number words, said one by one.
  sayWords(text) {
    return text.split(/[^a-z]+/).filter(Boolean).map((w) => this.lookup(w, null, w === 'point' ? -2 : null, null));
  }

  number(word, currency, isHead) {
    const suffix = /[a-z']+$/.exec(word)?.[0] || '';
    word = word.slice(0, word.length - suffix.length);
    const out = [];
    const say = (digits) => out.push(...this.sayWords(cardinal(digits)));
    const oneByOne = (digits) => chars(digits).forEach(say);
    if (word.startsWith('-')) {
      out.push(this.lookup('minus', null, null, null));
      word = word.slice(1);
    }
    const plain = word.replaceAll(',', '');
    if (isDigits(word) && ORDINALS.includes(suffix)) out.push(...this.sayWords(ordinal(word)));
    else if (!out.length && word.length === 4 && !currency && isDigits(word)) out.push(...this.sayWords(year(word)));
    else if (!isHead && !word.includes('.')) {
      if (plain[0] === '0' || plain.length > 3) oneByOne(plain);
      else if (plain.length === 3 && !plain.endsWith('00')) {
        say(plain[0]);
        if (plain[1] === '0') {
          out.push(this.lookup('O', null, -2, null));
          say(plain[2]);
        } else say(plain.slice(1));
      } else say(plain);
    } else if (word.split('.').length > 2 || !isHead) {
      for (const part of plain.split('.')) {
        if (!part) continue;
        if (part[0] === '0' || (part.length !== 2 && /[^0]/.test(part.slice(1)))) oneByOne(part);
        else say(part);
      }
    } else if (currency && (!word.includes('.') || word.split('.')[1].length < 3)) {
      const units = CURRENCIES[currency];
      let sums = plain.split('.').map((n, i) => (i && n ? n.padEnd(2, '0') : n || '0')).map((n, i) => [Number(n), n, units[i]]);
      if (sums.length > 1) sums = sums[1][0] === 0 ? sums.slice(0, 1) : sums[0][0] === 0 ? sums.slice(1) : sums;
      sums.forEach(([n, digits, unit], i) => {
        if (i) out.push(this.lookup('and', null, null, null));
        say(digits);
        out.push(n !== 1 && unit !== 'pence' ? this.stemS(unit + 's', null, null, null) : this.lookup(unit, null, null, null));
      });
    } else if (!word.includes('.')) out.push(...this.sayWords(ORDINALS.includes(suffix) ? ordinal(plain) : cardinal(plain)));
    else if (plain[0] === '.') out.push(...this.sayWords('point ' + chars(plain.slice(1)).map((d) => ONES[d]).join(' ')));
    else out.push(...this.sayWords(decimal(plain)));
    if (!out.length) return null;
    const ps = out.join(' ');
    return ['s', "'s"].includes(suffix) ? this.withS(ps) : ['ed', "'d"].includes(suffix) ? this.withEd(ps) : suffix === 'ing' ? this.withIng(ps) : ps;
  }

  isNumber(word, isHead) {
    if (!/[0-9]/.test(word)) return false;
    return (isHead ? /^-?[0-9,.]*$/ : /^[0-9,.]*$/).test(word.replace(/(ing|'d|ed|'s|st|nd|rd|th|s)$/, ''));
  }

  say(token, ctx) {
    let word = (token.alias ?? token.text).replace(/[‘’]/g, "'").normalize('NFKC');
    if (/^\d{1,3}('\d{3})+$/.test(word)) word = word.replaceAll("'", ',');  // 1'000'000, as the Swiss write it
    const ps = this.word(word, token.tag, word === lower(word) ? null : word === upper(word) ? 2 : 0.5, ctx);
    if (ps !== null) return token.currency ? `${ps} ${this.stemS(CURRENCIES[token.currency][0] + 's', null, null, null)}` : ps;
    return this.isNumber(word, token.head) ? this.number(word, token.currency, token.head) : null;
  }
}

// ---------- words in no list ----------

const ARPABET = '<pad> <unk> <s> </s> AA0 AA1 AA2 AE0 AE1 AE2 AH0 AH1 AH2 AO0 AO1 AO2 AW0 AW1 AW2 AY0 AY1 AY2 B CH D DH EH0 EH1 EH2 ER0 ER1 ER2 EY0 EY1 EY2 F G HH IH0 IH1 IH2 IY0 IY1 IY2 JH K L M N NG OW0 OW1 OW2 OY0 OY1 OY2 P R S SH T TH UH0 UH1 UH2 UW UW0 UW1 UW2 V W Y Z ZH'.split(' ');
const VOWEL_SOUNDS = { AA: 'ɑ', AE: 'æ', AO: 'ɔ', AW: 'W', AY: 'I', EH: 'ɛ', EY: 'A', IH: 'ɪ', IY: 'i', OW: 'O', OY: 'Y', UH: 'ʊ', UW: 'u' };
const CONSONANT_SOUNDS = { B: 'b', CH: 'ʧ', D: 'd', DH: 'ð', F: 'f', G: 'ɡ', HH: 'h', JH: 'ʤ', K: 'k', L: 'l', M: 'm', N: 'n', NG: 'ŋ', P: 'p', R: 'ɹ', S: 's', SH: 'ʃ', T: 't', TH: 'θ', V: 'v', W: 'w', Y: 'j', Z: 'z', ZH: 'ʒ' };

function fromArpabet(ps, word) {
  const isVowel = (p) => p !== undefined && (/\d$/.test(p) || p === 'UW');
  let out = '';
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i], prev = ps[i - 1], next = ps[i + 1], after = ps[i + 2];
    if (p === 'T' && isVowel(prev) && next === 'AH0' && after === 'N' && !isVowel(ps[i + 3])) {
      out += 'ʔn';
      i += 2;
    } else if (isVowel(p)) {
      const base = p.replace(/\d/, ''), weak = !/[12]$/.test(p);
      out += p.endsWith('1') ? PRIMARY : p.endsWith('2') ? SECONDARY : '';
      if (base === 'AH') {
        const syllable = prev !== undefined && ((next === 'L' && after === undefined && !isVowel(prev) && !['L', 'R', 'Y', 'W', 'SH', 'ZH', 'CH', 'JH'].includes(prev))
          || (next === 'N' && ['T', 'D', 'S', 'Z'].includes(prev) && !isVowel(after)));
        out += weak ? (syllable ? 'ᵊ' : 'ə') : 'ʌ';
      } else if (base === 'ER') out += weak ? 'əɹ' : 'ɜɹ';
      else if (base === 'IH' && weak && ((next === 'D' && after === undefined && ['T', 'D'].includes(prev))
        || (next === 'S' && after === 'T' && i + 3 === ps.length && word.endsWith('est'))
        || (next === 'Z' && after === undefined && ['S', 'Z', 'SH', 'ZH', 'CH', 'JH'].includes(prev)))) out += 'ᵻ';
      else out += VOWEL_SOUNDS[base];
    } else if (p === 'T' && (isVowel(prev) || prev === 'R') && next?.endsWith('0')) out += 'ɾ';
    else out += CONSONANT_SOUNDS[p];
  }
  return out;
}

// The arrays in a .safetensors file, by name.
export function readTensors(bytes) {
  const size = Number(new DataView(bytes.buffer, bytes.byteOffset, 8).getBigUint64(0, true));
  const all = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + size)));
  return Object.fromEntries(Object.entries(all).filter(([name]) => name !== '__metadata__')
    .map(([name, { shape: dims, data_offsets: [from, to] }]) => [name, { shape: dims, data: new Float32Array(bytes.slice(8 + size + from, 8 + size + to).buffer) }]));
}

// A small network that reads a word's letters and says how it probably sounds.
class Guesser {
  constructor(tensors) { this.t = tensors; }

  times(name, x) {
    const { data, shape: [rows, cols] } = this.t[name + (name === 'fc' ? '_w' : '')];
    const bias = this.t[name === 'fc' ? 'fc_b' : name.replace('_w_', '_b_')].data;
    const out = new Float32Array(rows);
    for (let r = 0, at = 0; r < rows; r++) {
      let sum = bias[r];
      for (let c = 0; c < cols; c++) sum += data[at++] * x[c];
      out[r] = sum;
    }
    return out;
  }

  step(part, x, h) {
    const a = this.times(part + '_w_ih', x), b = this.times(part + '_w_hh', h), n = h.length;
    const sigmoid = (v) => 1 / (1 + Math.exp(-v));
    return h.map((was, i) => {
      const reset = sigmoid(a[i] + b[i]), keep = sigmoid(a[n + i] + b[n + i]);
      return (1 - keep) * Math.tanh(a[2 * n + i] + reset * b[2 * n + i]) + keep * was;
    });
  }

  say(word) {
    const w = fold(lower(word));
    if (!/^[a-z]+$/.test(w)) return null;
    const row = (name, i) => this.t[name].data.subarray(i * 256, i * 256 + 256);
    let h = new Float32Array(256);
    for (const i of [...chars(w).map((c) => c.charCodeAt(0) - 94), 2]) h = this.step('enc', row('enc_emb', i), h);
    const out = [];
    for (let last = 2; out.length < 20;) {
      h = this.step('dec', row('dec_emb', last), h);
      const scores = this.times('fc', h);
      last = scores.indexOf(Math.max(...scores));
      if (last <= 3) break;
      out.push(ARPABET[last]);
    }
    return out.length ? fromArpabet(out, w) : null;
  }
}

const CONTRACTIONS = { s: '', ll: 'l', d: 'd', ve: 'v', re: 'ɹ', t: 't', m: 'm' };
const SYMBOL_WORDS = { '+': 'plus', '°': 'degrees', '%': 'percent', '&': 'and', '=': 'equals', '@': 'at', '/': 'slash' };
const NAME_STARTS = { o: 'O', d: 'd', l: 'l' };
const CAMEL = /(?<=[a-z])(?=[A-Z])/;

class Fallback {
  // lines: a long list of rarer words and how they're said.
  constructor(lines, guesser, lexicon) {
    this.table = new Map();
    for (const line of lines.split('\n')) {
      const tab = line.indexOf('\t');
      if (tab > 0) this.table.set(line.slice(0, tab), line.slice(tab + 1));
    }
    this.guesser = guesser;
    this.lexicon = lexicon;
  }

  word(w) {
    w = w.replaceAll('’', "'").replace(/^'+|'+$/g, '');
    const parts = w.split(CAMEL).filter(Boolean);
    if (parts.length > 1) {
      const said = parts.map((p) => this.word(p));
      if (parts[0] === 'Mc') said[0] = /^[kɡ]/.test(said[1] || '') ? 'mə' : 'mək';
      return said.filter(Boolean).join(' ');
    }
    const listed = this.table.get(lower(w)) ?? this.table.get(fold(lower(w)));
    if (listed !== undefined) return listed;
    const cut = w.lastIndexOf("'"), head = w.slice(0, Math.max(0, cut)), tail = lower(w.slice(cut + 1));
    if (head && has(CONTRACTIONS, tail)) {
      const said = this.word(head) || '';
      return tail === 's' ? said && said + (/(s|x|z|sh|ch)$/.test(lower(head)) ? 'ᵻz' : 'z') : said + CONTRACTIONS[tail];
    }
    if (cut >= 0) {
      const [first, ...rest] = w.split("'");
      return (has(NAME_STARTS, lower(first)) ? NAME_STARTS[lower(first)] : this.word(first) ?? '') + (this.word(rest.join("'")) ?? '');
    }
    return this.guesser.say(w.replace(/æ/g, 'ae').replace(/œ/g, 'oe').replace(/Æ/g, 'Ae').replace(/Œ/g, 'Oe'));
  }

  say(text) {
    const whole = this.table.get(lower(text));
    if (whole !== undefined && !CAMEL.test(text)) return whole;
    const runs = text.match(/[\p{L}\p{Nl}\p{No}]+(?:['’][\p{L}\p{Nl}\p{No}]+)*|\p{Nd}+|\s+|./gsu);
    const kind = (r) => (!r ? '' : /^\p{L}/u.test(r) ? 'L' : /^\p{Nd}/u.test(r) ? 'D' : /^\s/.test(r) ? ' ' : r);
    let out = '';
    runs.forEach((r, i) => {
      const k = kind(r), prev = kind(runs[i - 1]), next = kind(runs[i + 1]);
      if (k === 'L' || k === 'D') {
        const said = k === 'L' ? this.word(r) : this.table.get(r) ?? this.lexicon.sayWords(cardinal(r)).join(' ');
        if (said) out += (out && 'LD'.includes(prev) && prev && prev !== k ? ' ' : '') + said;
      } else if (k === '-') out += prev === 'D' && next === 'D' ? ` ${this.word('dash')} ` : prev === 'L' && next === 'L' ? '' : ' ';
      else if (PUNCTS.has(k)) out += k;
      else if (has(SYMBOL_WORDS, k)) out += ` ${this.word(SYMBOL_WORDS[k])} `;
      else if (k === '–' || k === ' ') out += ' ';
    });
    return out.replace(/ +/g, ' ').trim() || null;
  }
}

// ---------- a sentence ----------

const PIECES = /^['‘’]+|\p{Lu}(?=\p{Lu}\p{Ll})|(?:^-)?(?:\d?[,.]?\d)+|[-_]+|['‘’]{2,}|\p{L}*?(?:['‘’]\p{L})*?\p{Ll}(?=\p{Lu})|\p{L}+(?:['‘’]\p{L})*|[^-_\p{L}'‘’\d]|['‘’]/gu;

// Tokens as one, with what's said of them joined.
function joined(tokens, saying) {
  let sound = saying ? '' : null;
  if (saying) for (const t of tokens) sound += (t.apart && sound && !sound.endsWith(' ') && t.sound ? ' ' : '') + (t.sound ?? '');
  const weight = (t) => chars(t.text).reduce((n, c) => n + (c === lower(c) ? 1 : 2), 0);
  return {
    text: tokens.map((t, i) => t.text + (i < tokens.length - 1 ? t.space : '')).join(''),
    tag: tokens.reduce((best, t) => (weight(t) > weight(best) ? t : best)).tag,
    space: tokens.at(-1).space,
    head: tokens[0].head,
    currency: tokens.map((t) => t.currency).filter(Boolean).sort().at(-1) || null,
    alias: null,
    sound,
  };
}

// Words cut at capitals, digits and hyphens. Those written without a space between them
// stay together as a list.
function regroup(tokens) {
  const out = [];
  let currency = null;
  tokens.forEach((token, i) => {
    const parts = token.text.match(PIECES).map((text) => ({ text, tag: token.tag, space: '', head: true, apart: false, currency: null, alias: null, sound: null }));
    parts.at(-1).space = token.space;
    parts.forEach((t, j) => {
      if (t.tag === '$' && has(CURRENCIES, t.text)) {
        currency = t.text;
        t.sound = '';
      } else if (t.tag === ':' && (t.text === '-' || t.text === '–')) t.sound = '—';
      else if (PUNCT_TAGS.has(t.tag) && !/^[a-z]+$/i.test(t.text)) {
        t.sound = PUNCT_SOUNDS[t.tag] ?? chars(t.text).filter((c) => PUNCTS.has(c)).join('');
        currency = null;
      } else if (currency) {
        if (t.tag !== 'CD') currency = null;
        else if (j === parts.length - 1 && tokens[i + 1]?.tag !== 'CD') t.currency = currency;
      } else if (j > 0 && j < parts.length - 1 && t.text === '2' && isAlpha(chars(parts[j - 1].text).at(-1) + chars(parts[j + 1].text)[0])) t.alias = 'to';
      const last = out.at(-1);
      if (t.alias !== null || t.sound !== null) out.push(t);
      else if (Array.isArray(last) && !last.at(-1).space) {
        t.head = false;
        last.push(t);
      } else out.push(t.space ? t : [t]);
    });
  });
  return out.map((w) => (Array.isArray(w) && w.length === 1 ? w[0] : w));
}

// Whether the next word starts with a vowel changes how "the" and "to" are said.
function contextBefore(ctx, sound, token) {
  let vowel = ctx.vowel;
  for (const c of sound || '') {
    if (!VOWELS.has(c) && !CONSONANTS.has(c) && !PAUSES.has(c)) continue;
    vowel = PAUSES.has(c) ? null : VOWELS.has(c);
    break;
  }
  return { vowel, to: token.text === 'to' || token.text === 'To' || (token.text === 'TO' && ['TO', 'IN'].includes(token.tag)) };
}

// In a word made of parts, only some keep their full stress.
function settle(tokens) {
  const text = tokens.map((t, i) => t.text + (i < tokens.length - 1 ? t.space : '')).join('');
  const kinds = new Set(chars(text).filter((c) => !JUNK.has(c)).map((c) => (isAlpha(c) ? 0 : isDigits(c) ? 1 : 2)));
  const apart = /[ /]|\d['‘’]\d/.test(text) || kinds.size > 1;
  for (const t of tokens.slice(1)) t.apart = apart;
  if (apart) return;
  const weight = (ps) => chars(ps).reduce((n, c) => n + (DIPHTHONGS.has(c) ? 2 : 1), 0);
  const said = tokens.map((t, i) => [t.sound?.includes(PRIMARY) ? 1 : 0, t.sound ? weight(t.sound) : 0, i]).filter(([, , i]) => tokens[i].sound);
  const soften = (i) => (tokens[i].sound = stressed(tokens[i].sound, -0.5));
  if (said.length === 2 && tokens[said[0][2]].text.length === 1) return soften(said[1][2]);
  if (said.length < 2 || said.reduce((n, [p]) => n + p, 0) <= Math.floor((said.length + 1) / 2)) return;
  said.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]).slice(0, Math.floor(said.length / 2)).forEach(([, , i]) => soften(i));
}

export class Speller {
  // config, tokenizer, tagger: the voice's own files, parsed. lexicon and rare: its word
  // lists. tag(rows, count): runs the tagger and gives back its scores.
  constructor({ config, tokenizer, tagger, lexicon, rare, guesser, british, tag }) {
    Object.assign(this, { config, meta: tagger, tag });
    this.splitter = new Splitter(tokenizer);
    this.lexicon = new Lexicon(lexicon, british);
    this.fallback = new Fallback(rare, new Guesser(guesser), this.lexicon);
  }

  // The words of a sentence, each with its text, the space after it, its tag and sound.
  async words(text) {
    const split = this.splitter.split(text);
    const scores = await this.tag(tagRows(this.splitter, this.meta, split), split.length);
    const { labels } = this.meta;
    const tagged = split.map((t, i) => {
      const row = scores.subarray(i * labels.length, (i + 1) * labels.length);
      return { text: t.text, space: t.space, tag: labels[row.indexOf(Math.max(...row))] };
    });
    const words = regroup(tagged);
    let ctx = { vowel: null, to: false };
    // From the end back, since a word's sound depends on the one after it.
    for (const w of words.toReversed()) {
      if (!Array.isArray(w)) {
        w.sound ??= this.lexicon.say(w, ctx) ?? this.fallback.say(w.text);
        ctx = contextBefore(ctx, w.sound, w);
      } else ctx = this.sayParts(w, ctx);
    }
    return words.map((w) => (Array.isArray(w) ? joined(w, true) : w))
      .map((w) => ({ text: w.text, space: w.space, tag: w.tag, sound: (w.sound || '').replaceAll('ɾ', 'T').replaceAll('ʔ', 't') }));
  }

  // Finds the longest runs of the parts that are words, from the right.
  sayParts(w, ctx) {
    let left = 0, right = w.length;
    while (left < right) {
      const run = w.slice(left, right);
      const whole = joined(run, false);
      const sound = this.lexicon.say(whole, ctx);
      if (sound) {
        run.forEach((t, i) => (t.sound = i ? '' : sound));
        ctx = contextBefore(ctx, sound, whole);
        right = left;
        left = 0;
      } else if (left + 1 < right) left++;
      else {
        const t = w[--right];
        left = 0;
        if (everyIn(t.text, JUNK)) t.sound = '';
        else {
          const all = this.fallback.say(joined(w, false).text);
          w.forEach((x, i) => (x.sound = i ? '' : all));
          return ctx;
        }
      }
    }
    settle(w);
    return ctx;
  }

  // What the voice takes: a number for each sound and for the tag of its word. word[i] is
  // which word sound i belongs to, or -1. In parts, as the voice was made for so many at once.
  sounds(words) {
    const { vocab, tags } = this.config;
    const ids = [], kinds = [], word = [];
    words.forEach((w, i) => {
      for (const c of w.sound) {
        if (!has(vocab, c)) continue;
        ids.push(vocab[c]);
        kinds.push(tags[w.tag] ?? 0);
        word.push(i);
      }
      if (w.space) { ids.push(vocab[' ']); kinds.push(tags['<sp>']); word.push(-1); }
    });
    while (ids.length && ids[0] === vocab[' ']) [ids, kinds, word].forEach((a) => a.shift());
    while (ids.length && ids.at(-1) === vocab[' ']) [ids, kinds, word].forEach((a) => a.pop());
    const most = 510, parts = [];
    const pauses = new Set([...PAUSES].map((c) => vocab[c]));
    for (let from = 0, to; from < ids.length; from = to) {
      while (ids[from] === vocab[' ']) from++;
      to = Math.min(ids.length, from + most);
      if (to < ids.length) {
        const spaces = [];
        for (let i = from + 1; i <= to; i++) if (ids[i] === vocab[' ']) spaces.push(i);
        to = spaces.findLast((i) => pauses.has(ids[i - 1])) ?? spaces.at(-1) ?? to;
      }
      const ends = (a, end) => [end, ...a.slice(from, to), end];
      parts.push({ ids: ends(ids, 0), tags: ends(kinds, 0), word: ends(word, -1) });
    }
    return parts;
  }
}
