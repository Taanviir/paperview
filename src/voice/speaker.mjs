// The voice itself: a sentence in, its sound out. Runs in worker.js, and in the test.
import { Speller, readTensors } from './words.mjs';

export const RATE = 24000;
const PER_FRAME = 600;  // samples

// How much louder each voice is made, so they match.
const VOICES = { af_heart: 1.6, am_michael: 1.9, bf_emma: 0.9 };

// Random numbers around zero, the same every time, for the breath in the voice.
function noise(n, seed) {
  const out = new Float32Array(n);
  let s = seed;
  const next = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < n; i += 2) {
    const r = Math.sqrt(-2 * Math.log(1 - next())), a = 2 * Math.PI * next();
    out[i] = r * Math.cos(a);
    if (i + 1 < n) out[i + 1] = r * Math.sin(a);
  }
  return out;
}

// The same, changing no faster than 25 times a second: how unsteady the voice is.
function drift(n, seed) {
  const top = Math.floor((25 * n) / RATE);
  const parts = noise(2 * top + 2, seed);
  const out = new Float32Array(n), scale = Math.sqrt(2 / n);
  for (let k = 0; k <= top; k++) {
    // Turning by a fixed step each sample is much faster than a cosine for each.
    const step = (2 * Math.PI * k) / n, c = Math.cos(step), s = Math.sin(step);
    let x = parts[2 * k] * scale * (k ? 1 : Math.SQRT1_2), y = k ? parts[2 * k + 1] * scale : 0;
    for (let i = 0; i < n; i++) {
      out[i] += x;
      [x, y] = [x * c - y * s, x * s + y * c];
    }
  }
  return out;
}

export class Speaker {
  // ort: onnxruntime-web. part(name): the bytes of one of the voice's files.
  static async load(ort, part) {
    const s = new Speaker();
    s.ort = ort;
    s.part = part;
    const model = async (name) => ort.InferenceSession.create(await part(`onnx/${name}.onnx`), {
      executionProviders: ['wasm'],
      externalData: [{ path: `${name}.onnx.data`, data: await part(`onnx/${name}.onnx.data`) }],
    });
    s.models = {};
    for (const name of ['tagger', 'text_encoder', 'text_frames', 'decoder']) s.models[name] = await model(name);
    s.json = async (name) => JSON.parse(new TextDecoder().decode(await part(name)));
    s.files = { config: await s.json('config.json'), tokenizer: await s.json('frontend/tokenizer.json'), tagger: await s.json('frontend/tagger.json') };
    s.guesser = readTensors(await part('frontend/g2p.safetensors'));
    s.voices = readTensors(await part('voices.safetensors'));
    s.spellers = {};
    return s;
  }

  // American or British, by the voice's name. Read when first needed.
  speller(voice) {
    const british = voice[0] === 'b', which = british ? 'gb' : 'us';
    const unpacked = async (name) => new Response(new Blob([await this.part(`frontend/${name}-${which}.tsv.gz`)]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    return (this.spellers[which] ||= (async () => new Speller({
      ...this.files, guesser: this.guesser, british,
      lexicon: await unpacked('lexicon'),
      rare: await unpacked('espeak'),
      tag: async (rows, n) => (await this.models.tagger.run({ rows: new this.ort.Tensor('int64', rows, [n, 6, 4]) })).logits.data,
    }))());
  }

  // samples at 24 kHz, and where each word is: [first letter, past its last, start, end in
  // seconds]. null for text with nothing to say.
  async say(text, voice) {
    const speller = await this.speller(voice);
    const words = await speller.words(text);
    const parts = speller.sounds(words);
    if (!parts.length) return null;
    const made = [], times = new Map();
    let at = 0;
    for (const sounds of parts) {
      const { samples, frames } = await this.sound(sounds, voice);
      made.push(samples);
      sounds.word.forEach((w, i) => {
        const end = at + (frames[i] * PER_FRAME) / RATE;
        if (w >= 0) times.set(w, [times.get(w)?.[0] ?? at, end]);
        at = end;
      });
    }
    const samples = new Float32Array(made.reduce((n, part) => n + part.length, 0));
    made.reduce((n, part) => (samples.set(part, n), n + part.length), 0);

    let letter = 0;
    const spans = [];
    words.forEach((w, i) => {
      if (times.has(i) && /[\p{L}\p{N}]/u.test(w.text)) spans.push([letter, letter + w.text.length, ...times.get(i)]);
      letter += w.text.length + w.space.length;
    });
    return { samples, words: spans };
  }

  // One part of it, and how many frames each of its sounds takes.
  async sound({ ids, tags }, voice) {
    const { Tensor } = this.ort;
    const n = ids.length;
    const pack = this.voices[voice].data, row = Math.min(n - 3, pack.length / 256 - 1);
    const style = new Tensor('float32', pack.slice(row * 256, row * 256 + 256), [1, 256]);
    const whole = (a) => new Tensor('int64', BigInt64Array.from(a, BigInt), [1, a.length]);
    const { hidden, feat, dur } = await this.models.text_encoder.run({ ids: whole(ids), tags: whole(tags), style, speed: new Tensor('float32', [1], [1]) });
    const frames = Array.from(dur.data, Number), total = frames.reduce((a, b) => a + b, 0);
    const { asr, f0, energy } = await this.models.text_frames.run({ hidden, feat, dur, style, frames: new Tensor('float32', new Float32Array(total), [total]) });
    const size = total * PER_FRAME;
    const { audio } = await this.models.decoder.run({ asr, f0, energy, style, noise: new Tensor('float32', noise(size, 1), [1, size]), jitter: new Tensor('float32', drift(size, 2), [1, size]) });
    return { samples: audio.data.map((x) => Math.max(-1, Math.min(1, x * VOICES[voice]))), frames };
  }
}
