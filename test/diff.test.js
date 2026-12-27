// The word diff behind Compare.
const assert = require('assert');
const { diff, words: wordsIn } = require('../src/renderer/diff.js');

const words = (s) => (s ? s.split(' ') : []);
const check = (a, b, removed, added, what) => {
  const r = diff(words(a), words(b));
  assert.deepStrictEqual(r.removed.map((i) => words(a)[i]), removed, what + ': removed');
  assert.deepStrictEqual(r.added.map((i) => words(b)[i]), added, what + ': added');
};
check('a b c', 'a b c', [], [], 'the same');
check('a b c', 'a x c', ['b'], ['x'], 'one word changed');
check('a b c d', 'a c d', ['b'], [], 'one removed');
check('a c', 'a b b c', [], ['b', 'b'], 'two added');
check('', 'a b', [], ['a', 'b'], 'all new');
check('the cat sat on the mat', 'the dog sat on a mat', ['cat', 'the'], ['dog', 'a'], 'scattered');

// Every word of a is kept or removed, every word of b kept or added, and the kept ones match.
for (let t = 0; t < 300; t++) {
  const rand = (n) => Array.from({ length: n }, () => 'abcde'[Math.floor(Math.random() * 5)]);
  const a = rand(Math.floor(Math.random() * 30)), b = rand(Math.floor(Math.random() * 30));
  const { removed, added } = diff(a, b);
  const keptA = a.filter((_w, i) => !removed.includes(i)), keptB = b.filter((_w, i) => !added.includes(i));
  assert.deepStrictEqual(keptA, keptB, 'what both keep is the same');
}

// Past the limit, the whole middle is marked instead of searched.
const big = diff(words('x a b c same d e f y'), words('x 1 2 3 same 4 5 6 y'), 3);
assert.deepStrictEqual([big.removed.length, big.added.length], [7, 7]);

// A line's words, in any alphabet. Chinese has no spaces to tell its words by.
for (const [line, parts] of [
  ['the cat, x_1', ['the', ' ', 'cat', ',', ' ', 'x_1']],
  ['\u041c\u043e\u0439 \u043a\u043e\u0442', ['\u041c\u043e\u0439', ' ', '\u043a\u043e\u0442']],
  ['\u0627\u0644\u0645\u062f\u0631\u0633\u0629 \u0643\u0628\u064a\u0631\u0629', ['\u0627\u0644\u0645\u062f\u0631\u0633\u0629', ' ', '\u0643\u0628\u064a\u0631\u0629']],
  ['\u6211\u4eca\u5929 ok', ['\u6211', '\u4eca', '\u5929', ' ', 'ok']],
  ['', []],
]) assert.deepStrictEqual([...wordsIn(line)], parts);

console.log('ok: Compare finds the words removed and added');
