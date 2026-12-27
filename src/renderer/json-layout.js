// Lays out JSON written as one long line, so it can be read. Only the space between its parts
// changes: numbers, names and their order stay as the file has them, which parsing it would
// not promise. It also takes the start of a file, cut anywhere. test/json-layout.test.js checks it.
const JsonLayout = (() => {
  const SHORT = 80;  // what fits in this much stays on one line
  const LONGEST = 1e8;  // brackets inside brackets by the thousand would come to more than can be shown

  // null for a text that isn't one long line of JSON.
  function layout(text) {
    const line = text.trim();
    if (line.length <= SHORT || !/^[[{]/.test(line) || line.includes('\n')) return null;
    const out = [];
    const open = [];  // for each list or object it's inside: where it starts in out, and itself on one line while that's short
    let size = 0, afterValue = false;
    const newLine = () => '\n' + '  '.repeat(open.length);
    const put = (part) => { out.push(part); size += part.length; };
    const add = (part, short = part) => {
      put(part);
      const inside = open.at(-1);
      if (inside?.short) inside.short = inside.short.length + short.length <= SHORT ? inside.short + short : null;
    };
    for (const [part] of line.matchAll(/"[^"\\]*(?:\\[^][^"\\]*)*(?:"|\\?$)|[[\]{},:]|[^\s"[\]{},:]+/g)) {
      if (size > Math.min(LONGEST, line.length * 50)) return null;
      const isValue = !'[]{},:'.includes(part);
      if (isValue && (afterValue || (part[0] !== '"' && part.includes('\'')))) return null;  // words, or JavaScript
      afterValue = isValue;
      if (part === '[' || part === '{') {
        if (open.length) open.at(-1).short = null;
        open.push({ at: out.length, size, short: part });
        put(part + newLine());
      } else if (part === ']' || part === '}') {
        const inside = open.pop();
        if (inside?.short) {
          out.length = inside.at;
          size = inside.size;
          put(inside.short + part);
        } else put(newLine() + part);
      } else if (part === ',') add(',' + newLine(), ', ');
      else if (part === ':') add(': ');
      else add(part);
    }
    return out.join('');
  }
  return { layout };
})();
if (typeof module === 'object') module.exports = JsonLayout;
