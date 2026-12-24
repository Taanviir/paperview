// Where a comment on some lines belongs after the file changed: it remembers the lines it was
// made on, and the ones around them. test/agents.test.js checks it.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CommentPlace = factory();
})(typeof self !== 'undefined' ? self : this, function () {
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
  return { anchorOf, placeOf };
});
