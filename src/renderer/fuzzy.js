// Scores how well the typed letters match a path, in order but not necessarily together,
// as in VS Code's Ctrl+P. Letters in the name, at word starts and in a row score higher.
// -1 if they don't all appear. Both in lower case.
function fuzzyScore(query, rel) {
  const name = Math.max(rel.lastIndexOf('/'), rel.lastIndexOf('\\')) + 1;
  let score = 0, at = 0, run = 0;
  for (const ch of query) {
    const i = rel.indexOf(ch, at);
    if (i < 0) return -1;
    run = i === at ? run + 1 : 0;
    score += 1 + run * 2 + (i >= name ? 3 : 0) + (i === 0 || '\\/ ._-'.includes(rel[i - 1]) ? 4 : 0);
    at = i + 1;
  }
  return score - rel.length / 100;
}

// The same for a file or a folder found by its name. A name that holds the letters in a row beats one
// with them scattered, and each folder further down counts against it: what's looked for is
// rarely buried deep. Several words can each be anywhere in the path, the last in the name.
const IN_A_ROW = 50;  // scores from here on
function nameScore(query, path) {
  // Most files miss a letter, so that's settled first.
  let from = 0;
  if (!/\s/.test(query)) for (const ch of query) if (!(from = path.indexOf(ch, from) + 1)) return -1;
  const words = query.split(/\s+/).filter(Boolean);
  const parts = path.split(/[\\/]/).filter(Boolean);
  const name = parts.at(-1) || path;
  const deep = Math.min(48, parts.length * 4) + path.length / 100;
  if (words.length > 1 && name.includes(words.at(-1)) && words.every((w) => path.includes(w))) return 130 - deep;
  const q = words.join('');
  // A name that is what was typed, or starts with it, is worth a few folders of depth.
  if (name.includes(q)) return 100 + (name === q || name.startsWith(q + '.') ? 30 : name.startsWith(q) ? 15 : 0) + (/[ ._-]/.test(name[name.indexOf(q) - 1]) ? 4 : 0) - deep;
  const score = Math.max(fuzzyScore(q, name) + 5, fuzzyScore(q, path));
  return fuzzyScore(q, path) < 0 ? -1 : Math.max(0, Math.min(IN_A_ROW - 1, score - deep / 4));
}

if (typeof module === 'object') module.exports = { fuzzyScore, nameScore };
