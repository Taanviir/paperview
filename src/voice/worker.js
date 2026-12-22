// Makes the speech away from the page, which would stutter while it's done. Asked for a
// sentence, it answers with a sound file and when each word is said. It asks the page for
// the voice's files, since only the main process can read them.
import * as ort from '../../node_modules/onnxruntime-web/dist/ort.wasm.bundle.min.mjs';
import { Speaker } from './speaker.mjs';

const RATE = 24000;
const waiting = new Map();
const part = (name) => new Promise((resolve, reject) => {
  waiting.set(name, { resolve, reject });
  postMessage({ need: name });
});

let speaker;
async function load() {
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmBinary = await part('engine');
  return Speaker.load(ort, part);
}

// pause: seconds of quiet after it.
function soundFile(samples, pause) {
  const size = (samples.length + Math.round(pause * RATE)) * 2;
  const view = new DataView(new ArrayBuffer(44 + size));
  const letters = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  letters(0, 'RIFF'); view.setUint32(4, 36 + size, true); letters(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  letters(36, 'data'); view.setUint32(40, size, true);
  new Int16Array(view.buffer, 44, samples.length).set(samples.map((x) => x * 32767));
  return view.buffer;
}

async function say({ id, text, voice, pause }) {
  try {
    const said = await (await (speaker ||= load())).say(text, voice);
    if (!said) return postMessage({ id });
    const sound = soundFile(said.samples, pause);
    postMessage({ id, sound, words: said.words }, [sound]);
  } catch (e) {
    postMessage({ id, error: e.message });
  }
}

let last = Promise.resolve();  // one at a time: the model can't do two
onmessage = ({ data }) => {
  if (data.id) return void (last = last.then(() => say(data)));
  const { resolve, reject } = waiting.get(data.name);
  waiting.delete(data.name);
  data.error ? reject(new Error(data.error)) : resolve(data.bytes);
};
