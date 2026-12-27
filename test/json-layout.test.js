// JSON on one long line is laid out without changing what it says.
const assert = require('assert');
const { layout } = require('../src/renderer/json-layout.js');

const squeeze = (s) => s.replace(/("(?:[^"\\]|\\.)*")|\s+/g, '$1');
const long = 'x'.repeat(90);

assert.strictEqual(layout(`{"a":1,"list":[1,2,{"b":[]}],"o":{},"short":{"n":-1.50,"t":true},"long":"${long}"}`), `{
  "a": 1,
  "list": [
    1,
    2,
    {
      "b": []
    }
  ],
  "o": {},
  "short": {"n": -1.50, "t": true},
  "long": "${long}"
}`);

// As written: big and precise numbers, a name twice, escapes, brackets and commas in strings.
const odd = `[12345678901234567890,1.10,1e400,{"a":1,"a":2},"\\"],{,:\\\\","\\u00e9 é",[["${long}"]]]`;
assert.strictEqual(squeeze(layout(odd)), odd);
for (const value of [[[], {}, [[]], long], { a: { b: { c: [1, [2, { d: null }]] } }, long }, Array.from({ length: 50 }, (_, i) => ({ i, s: `a, "b": [${i}]` }))]) {
  assert.deepStrictEqual(JSON.parse(layout(JSON.stringify(value))), value);
}

// The start of a file, cut anywhere, and brackets that don't match: nothing is lost.
const whole = JSON.stringify({ list: [{ id: 1, text: 'one \\ "two"\n' }, [2, 3]], long, end: { a: [true, null] } });
for (let n = 81; n < whole.length; n++) assert.strictEqual(squeeze(layout(whole.slice(0, n)) + '"'), squeeze(whole.slice(0, n) + '"'), `cut at ${n}`);
assert.strictEqual(squeeze(layout(`[1]]}${long}{`)), `[1]]}${long}{`);

// Left alone: laid out already, short, or not JSON.
const odder = [`[2024-01-01 12:00] a line of a log, ${long}`, `{name: 'hello, big, world', other: 'this is ${long}'}`, '['.repeat(20000), '['.repeat(30000)];
for (const text of ['', '{"a":1}', `{\n"a":"${long}"}`, `plain ${long}`, ...odder]) assert.strictEqual(layout(text), null, text.slice(0, 40));

console.log('ok: JSON on one line is laid out');
