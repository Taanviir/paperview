// The changes between two lists of words: Myers' algorithm, after setting aside what the
// two share at the start and end, which is most of a document compared with its next
// version. The page loads this with a <script> tag; test/diff.test.js checks it.
const Diff = (() => {
  // Returns { removed, added }: the indexes in a that b doesn't have, and in b that a
  // doesn't. Past maxEdits changes it stops looking for the best match and marks the whole
  // differing middle, which keeps two unrelated files from taking seconds.
  function diff(a, b, maxEdits = 3000) {
    let start = 0;
    while (start < a.length && start < b.length && a[start] === b[start]) start++;
    let endA = a.length, endB = b.length;
    while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }
    const n = endA - start, m = endB - start;
    const removed = [], added = [];
    const range = (from, to) => Array.from({ length: to - from }, (_v, i) => from + i);
    if (!n || !m) return { removed: range(start, endA), added: range(start, endB) };

    const max = Math.min(n + m, maxEdits);
    const v = new Int32Array(2 * max + 2);
    const trace = [];
    let found = -1;
    for (let d = 0; d <= max && found < 0; d++) {
      trace.push(v.slice());
      for (let k = -d; k <= d; k += 2) {
        const down = k === -d || (k !== d && v[max + k - 1] < v[max + k + 1]);
        let x = down ? v[max + k + 1] : v[max + k - 1] + 1;
        let y = x - k;
        while (x < n && y < m && a[start + x] === b[start + y]) { x++; y++; }
        v[max + k] = x;
        if (x >= n && y >= m) { found = d; break; }
      }
    }
    if (found < 0) return { removed: range(start, endA), added: range(start, endB) };

    // Walk the trace back from the end to find which words were removed and added.
    let x = n, y = m;
    for (let d = found; d > 0; d--) {
      const prev = trace[d];
      const k = x - y;
      const down = k === -d || (k !== d && prev[max + k - 1] < prev[max + k + 1]);
      const pk = down ? k + 1 : k - 1;
      const px = prev[max + pk], py = px - pk;
      while (x > px && y > py) { x--; y--; }
      if (down) added.push(start + --y);
      else removed.push(start + --x);
    }
    return { removed: removed.reverse(), added: added.reverse() };
  }

  // A line's words, spaces and other characters. Languages written without spaces go letter by letter.
  const WORDS = /[[\p{L}\p{M}\p{N}_]--[\p{scx=Han}\p{scx=Hira}\p{scx=Kana}\p{scx=Thai}\p{scx=Laoo}\p{scx=Khmr}\p{scx=Mymr}]]+|\s+|\S/gv;
  const words = (line) => line.match(WORDS) || [];

  return { diff, words };
})();
if (typeof module === 'object') module.exports = Diff;
