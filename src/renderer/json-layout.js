// Lays out JSON written as one long line, so it can be read. Only the space between its parts
// changes: numbers, names and their order stay as the file has them, which parsing it would
// not promise. It also takes the start of a file, cut anywhere. test/json-layout.test.js checks it.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.JsonLayout = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const SHORT = 80;  // what fits in this much stays on one line

  // null for a text that isn't one long line of JSON.
  function layout(text) {
    const line = text.trim();
    if (line.length <= SHORT || !/^[[{]/.test(line) || line.includes('\n')) return null;
    const out = [];
    const open = [];  // for each list or object it's inside: where it starts in out, and itself on one line while that's short
    const newLine = () => '\n' + '  '.repeat(open.length);
    const add = (part, short = part) => {
      out.push(part);
      const inside = open.at(-1);
      if (inside?.short) inside.short = inside.short.length + short.length <= SHORT ? inside.short + short : null;
    };
    for (const [part] of line.matchAll(/"[^"\\]*(?:\\[^][^"\\]*)*(?:"|\\?$)|[[\]{},:]|[^\s"[\]{},:]+/g)) {
      if (part === '[' || part === '{') {
        if (open.length) open.at(-1).short = null;
        open.push({ at: out.length, short: part });
        out.push(part + newLine());
      } else if (part === ']' || part === '}') {
        const inside = open.pop();
        if (inside?.short) {
          out.length = inside.at;
          out.push(inside.short + part);
        } else out.push(newLine() + part);
      } else if (part === ',') add(',' + newLine(), ', ');
      else if (part === ':') add(': ');
      else add(part);
    }
    return out.join('');
  }
  return { layout };
});
