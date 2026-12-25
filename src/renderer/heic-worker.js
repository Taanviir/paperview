// iPhone photos (HEIC) as JPEG, away from the page. Chromium can't read them, and Windows only
// with a codec from its store.
import libheif from '../../node_modules/libheif-js/libheif-wasm/libheif-bundle.mjs';

onmessage = async ({ data: { id, bytes } }) => {
  try {
    const lib = typeof libheif === 'function' ? await libheif() : libheif;
    const all = new lib.HeifDecoder().decode(bytes);
    if (!all.length) throw new Error('No picture in it.');
    const image = all.find((i) => i.is_primary()) || all[0], width = image.get_width(), height = image.get_height();
    const pixels = new ImageData(width, height);
    await new Promise((resolve, reject) => image.display(pixels, (done) => (done ? resolve() : reject(new Error('It could not be drawn.')))));
    all.forEach((i) => i.free());
    const canvas = new OffscreenCanvas(width, height);
    canvas.getContext('2d').putImageData(pixels, 0, 0);
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.95 });
    postMessage({ id, blob });
  } catch (e) {
    postMessage({ id, error: String(e?.message || e) });
  }
};
