// The voice for reading aloud: words are said as they should be, and take as long as in the
// original program (huggingface.co/drmhse/nano-edge-tts-standalone), to the sample.
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import * as ort from 'onnxruntime-web/wasm';
import { Speaker } from '../src/voice/speaker.mjs';

const { download, read } = createRequire(import.meta.url)('../src/voice/files.js');
const root = path.join(import.meta.dirname, '..');
const dir = path.join(root, 'node_modules/.cache/voice');
await download(dir, { fetch });

ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmBinary = fs.readFileSync(path.join(root, 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm'));
const speaker = await Speaker.load(ort, async (name) => new Uint8Array(await read(dir, name)));

// Lengths of the author's own sample clips.
for (const [voice, text, samples] of [
  ['af_heart', 'The lighthouse keeper climbed the stairs each evening, counting every step out of habit, and lit the lamp before the first ships came into view.', 195000],
  ['am_michael', 'After three days of rain the valley finally cleared, and the whole town came out to see how far the water had risen.', 190200],
]) assert.strictEqual((await speaker.say(text, voice)).samples.length, samples, voice);

const text = 'It is the study of vector spaces.';
const said = await speaker.say(text, 'bf_emma');
assert.deepStrictEqual(said.words.map(([from, to]) => text.slice(from, to)), ['It', 'is', 'the', 'study', 'of', 'vector', 'spaces']);
said.words.forEach(([, , start, end], i, all) => assert(start < end && (!i || start >= all[i - 1][3] - 1e-9), 'words follow one another'));
assert(said.words.at(-1)[3] <= said.samples.length / 24000, 'and end before the sound does');
assert(said.samples.every((x) => Math.abs(x) <= 1) && said.samples.some((x) => Math.abs(x) > 0.2), 'there is sound');
// More than the voice can take at once.
const sums = 'The totals were 1,234,567, 2,345,678, 3,456,789, 4,567,891, 5,678,912, 6,789,123 and 7,891,234 in the ten regions we looked at last year.';
const all = await speaker.say(sums, 'af_heart');
assert.deepStrictEqual(all.words.map(([from, to]) => sums.slice(from, to)), sums.replace(/,(?= )|\.$/g, '').split(' '), 'all of it is said');
all.words.forEach(([, , start, end], i, words) => assert(start < end && (!i || start >= words[i - 1][3] - 1e-9)));
assert(all.words.at(-1)[3] <= all.samples.length / 24000);
assert.strictEqual(await speaker.say('—', 'af_heart').then((s) => s?.words.length || 0), 0);

const speller = await speaker.speller('af_heart');
const sounds = async (s) => (await speller.words(s)).filter((w) => /[\p{L}\p{N}]/u.test(w.text)).map((w) => w.sound).join(' ');
const same = async (a, b) => assert.strictEqual((await sounds(a)).replace(/[ˈˌ]/g, ''), (await sounds(b)).replace(/[ˈˌ]/g, ''), a);
assert.match(await sounds('I read it yesterday.'), /ɹˈɛd/);
assert.match(await sounds('I will read it to him.'), /ɹˈid/);
await same('It was 1998.', 'It was nineteen ninety eight.');
await same('The 42nd one', 'The forty second one');
await same('Dr. Smith', 'Doctor Smith');
assert.match(await sounds('It cost $3.50.'), /dˈɑləɹz/);
await same('It costs $3.5 today.', 'It costs $3.50 today.');
await same('It cost $5, 6 years ago.', 'It cost five dollars, six years ago.');
await same('It cost $5–10 then.', 'It cost $5–$10 then.');
await same("He is 6'2 tall.", 'He is six two tall.');
await same("All 1'000'000 of them", 'All one million of them');
assert.doesNotMatch(await sounds("We saw constructor'abc here."), /native/);
for (const s of ["He is 6'2 tall", 'It opens at 7’30 now', "All 1'000'000 of them"]) assert.strictEqual((await speller.words(s)).map((w) => w.text + w.space).join(''), s, 'no letter is lost');
assert.deepStrictEqual(speller.splitter.split('milk and/or/maybe tea').map((t) => t.text), ['milk', 'and/or', '/', 'maybe', 'tea']);
for (const odd of ['constructor', '__proto__', 'x² + y = z', '你好 there', '👍🏽 ok', 'a'.repeat(400), '99999999999999999999999999', 'O’Brien’s MacBook-Pro v2.0.1']) await speaker.say(odd, 'af_heart');

console.log('ok - the voice says words, numbers and names as it should');
process.exit(0);
