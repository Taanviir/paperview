// Where a comment belongs after the file changed. On lines, it remembers those and the ones
// around them; on words in a document, the words. test/agents.test.js checks it.
const CommentPlace = (() => {
  const AROUND = 2, QUOTED = 20;
  const same = (a, b) => (a ?? '').trim() === (b ?? '').trim();

  // line, endLine: counted from 1, the last one included.
  function anchorOf(lines, line, endLine = line) {
    const from = Math.max(1, Math.min(line, lines.length)), to = Math.max(from, Math.min(endLine, lines.length));
    const cut = (a, b) => lines.slice(Math.max(0, a), b).map((l) => l.slice(0, 300));
    return { line: from, endLine: to, quote: cut(from - 1, Math.min(to, from - 1 + QUOTED)), before: cut(from - 1 - AROUND, from - 1), after: cut(to, to + AROUND) };
  }

  // { line, endLine } in these lines, or null if what it was about is gone. Of several places
  // with the same text, the one with the same lines around it wins, then the nearest.
  function placeOf(lines, anchor) {
    const { line, endLine, quote, before, after } = anchor, count = endLine - line;
    let best = null;
    const blank = quote.every((q) => !q.trim());
    for (let i = 0; i + quote.length <= lines.length; i++) {
      if (!quote.every((q, n) => same(q, lines[i + n].slice(0, 300)))) continue;
      const around = before.filter((b, n) => same(b, lines[i - before.length + n]?.slice(0, 300))).length
        + after.filter((a, n) => same(a, lines[i + count + 1 + n]?.slice(0, 300))).length;
      if (blank && !around) continue;
      const score = around * 1e6 - Math.abs(i + 1 - line);
      if (!best || score > best.score) best = { score, line: i + 1 };
    }
    return best && { line: best.line, endLine: Math.min(best.line + count, lines.length) };
  }
  // The text without what differs between a file and a quote of it: spaces, line ends, hyphens
  // and the kind of quote marks. at: where each letter left was. loose: letters and digits only.
  const SKIP = /[\s\p{Pd}\u00ad\u200b-\u200d\ufeff]/u, OTHER = /[^\p{L}\p{N}]/u;
  const QUOTES = { '\u2018': "'", '\u2019': "'", '\u201c': '"', '\u201d': '"', '\u2026': '...' };
  function squeeze(text, loose = false) {
    const out = [], at = [], skip = loose ? OTHER : SKIP;
    let i = 0;
    for (const c of text) {
      if (!skip.test(c)) {
        const letters = (QUOTES[c] || (c < '\u0080' ? c : c.normalize('NFKC'))).toLowerCase();
        out.push(letters);
        for (let n = 0; n < letters.length; n++) at.push(i);  // an emoji counts as two, as it does in the text
      }
      i += c.length;
    }
    return { text: out.join(''), at };
  }

  const MOST = 2000;  // places looked at, for a word that's everywhere
  // Where some words are in a text: [from, to], or null. Of several places, the first
  // inside near, [from, to] as well, wins, then the first.
  // until: the words it goes on to, after those. hays: squeezed copies of the text, kept there from one search to the next.
  function findWords(text, { words, until }, near = null, hays = {}) {
    for (const loose of [false, true]) {
      const hay = (hays[loose] ||= squeeze(text, loose)), needle = squeeze(words, loose).text;
      if (!needle) continue;
      let best = null, n = 0;
      for (let i = hay.text.indexOf(needle); i >= 0 && n < MOST; i = hay.text.indexOf(needle, i + 1), n++) {
        const from = hay.at[i], score = (near && from >= near[0] && from < near[1] ? 1 : 0);
        if (best && score <= best.score) continue;
        const last = hay.at[i + needle.length - 1];
        best = { score, from, to: last + (text.codePointAt(last) > 0xffff ? 2 : 1) };
      }
      if (!best) continue;
      if (!until) return [best.from, best.to];
      const end = findWords(text.slice(best.to), { words: until });
      return end && [best.from, best.to + end[1]];
    }
    return null;
  }
  // Where a part of a page, in percent, is once the page is turned clockwise.
  function turned({ x, y, w, h }, degrees) {
    for (let left = degrees; left > 0; left -= 90) [x, y, w, h] = [100 - y - h, x, h, w];
    return { x, y, w, h };
  }
  return { anchorOf, placeOf, findWords, turned };
})();
if (typeof module === 'object') module.exports = CommentPlace;
