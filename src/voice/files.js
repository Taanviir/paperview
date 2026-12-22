// The voice for Read aloud: which files it's made of, and getting them. They're downloaded
// the first time someone reads aloud, as most people never will. Kept in plain Node so the
// test can use it.
const fs = require('fs');
const path = require('path');
const { createHash } = require('crypto');

// One version, so the voice can't change under us. Each file is checked against its hash.
const FROM = 'https://huggingface.co/drmhse/nano-edge-tts-standalone/resolve/4a13cf6c24be11412108a1f31d63da86137ca815/';
const FILES = {
  'config.json': [2831, '07a427c064a8ccec23c6b6a310a40dc39f7ad26f61e1a5653796358a670fa590'],
  'voices.safetensors': [14625000, '792976381ed89db1102fd8e07dd925d5225ec0689bec01ce4805b949b24c795c'],
  'frontend/tokenizer.json': [284979, 'a77a7cd75d30205d793974c1f0630480d56c3f710fa43256dbb17861ea812202'],
  'frontend/tagger.json': [521, '0298b01f19d2a6b54e3c7d52a372b9d16eafcfe41a8ea1dd1f5ee84867c8376a'],
  'frontend/g2p.safetensors': [3340544, 'a6d11170f62732f85dd5187031320973a994cc2893697bab62512f488c44cd38'],
  'frontend/lexicon-us.tsv.gz': [1385785, '654a407e7b485982807cad5f521f9313c6f24c57a322b29cfe71a12de935a4b1'],
  'frontend/lexicon-gb.tsv.gz': [1477960, 'ba3f1be6bd99371d3bcd963d838ffe4f2b6b2d345e286127cb9d21b51acdf3e1'],
  'frontend/espeak-us.tsv.gz': [5449429, '619bb09ef33f010dca599f1f1750e01fae31fc0cb5e1c275e6d6a0b6a25e334a'],
  'frontend/espeak-gb.tsv.gz': [6065565, '0b739a978f9982050e8f64ce7bad038710006d86b3d4f135547e31a9af4a75e2'],
  'onnx/tagger.onnx': [114942, '27aa3bf2ef69dd9da00aac56f56dfaecf5dec52f5157bd46f31e3982ace70c2e'],
  'onnx/text_encoder.onnx': [406025, 'aeaac6c4ec4e45f252499396e35785845bc02c47ff8fcd4b431702a87799c634'],
  'onnx/text_frames.onnx': [109725, 'ebfc495e7f9973f92451df5645a02dabbb3024d8797840dfa3cf53eaa8bc33bc'],
  'onnx/decoder.onnx': [722761, 'fd56ed745ce4dc8baab16afc050ef7698ec20ab74ab583d05d04e58ea5f6181b'],
  'onnx/tagger.onnx.data': [6281856, '8cebfb04d4122a0548636e032d36c78fcbebf0b676300f3e4b211550b4cd2761'],
  'onnx/text_encoder.onnx.data': [5803008, '95816a1791695af0b566b8c9ff4adb6890d19c372154b21b9e54649e2e785b52'],
  'onnx/text_frames.onnx.data': [273664, '19ce2c56e8f990d74da1c50d051b840e9ab4dc15e0dcf2ff4be87c46fde40327'],
  'onnx/decoder.onnx.data': [10540568, '31f7d54b85bb7b5c786f47899d2caa7810bb875bf2662199bf0ba9cf146b9c62'],
};
const SIZE = Object.values(FILES).reduce((n, [size]) => n + size, 0);

const sizeOf = (file) => { try { return fs.statSync(file).size; } catch { return -1; } };
const missing = (dir) => Object.keys(FILES).filter((name) => sizeOf(path.join(dir, name)) !== FILES[name][0]);

// Gets what isn't there yet, so a download that was cut off goes on from the file it was at.
// fetch: Electron's, which knows the system's proxy, or Node's.
async function download(dir, { fetch, signal, onProgress = () => {} }) {
  const todo = missing(dir);
  let done = SIZE - todo.reduce((n, name) => n + FILES[name][0], 0);
  for (const name of todo) {
    const [size, sha] = FILES[name];
    const file = path.join(dir, name), part = file + '.part';
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const hash = createHash('sha256');
    const out = fs.openSync(part, 'w');
    let got = 0;
    try {
      const r = await fetch(FROM + name, { signal });
      if (!r.ok) throw new Error(`the server answered ${r.status}`);
      for await (const chunk of r.body) {
        got += chunk.length;
        if (got > size) break;
        hash.update(chunk);
        fs.writeSync(out, chunk);
        onProgress((done + got) / SIZE);
      }
    } finally {
      fs.closeSync(out);
    }
    if (got !== size || hash.digest('hex') !== sha) {
      fs.rmSync(part);
      throw new Error('a file came through damaged');
    }
    fs.renameSync(part, file);
    done += size;
  }
}

const read = (dir, name) => {
  if (!Object.hasOwn(FILES, name)) throw new Error('Not part of the voice.');
  return fs.promises.readFile(path.join(dir, name));
};

module.exports = { SIZE, missing, download, read };
