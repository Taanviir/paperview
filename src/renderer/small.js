// Folder view's previews of Word files, slides, spreadsheets and text: the file itself, drawn by what draws it when
// it's open, cut down to its start and made small. One at a time, while the user rests, and only a few are kept.

const SMALL = { docx: 5, pptx: 15, sheet: 3, text: 5 };  // the largest that are read, in MB
const SMALL_WIDTH = 164, SMALL_HEIGHT = 113;
const MAX_SMALL = 48;
// path -> { time, el, drop }, the one used last at the end. el is null for a file that can't be drawn.
const small = { made: new Map(), queue: [], running: false };
const drawsSmall = (path) => kindOf(path) in SMALL && !['doc', 'ppt'].includes(extOf(path));

// A Word file's first paragraphs, as a file: all of a long one would take seconds.
const FIRST_BLOCKS = 40;
async function startOfDocx(bytes) {
  const zip = await JSZip.loadAsync(bytes), at = 'word/document.xml', xml = await zip.file(at)?.async('string');
  if (!xml || xml.length < 200000) return bytes;
  const doc = new DOMParser().parseFromString(xml, 'application/xml'), body = doc.getElementsByTagNameNS('*', 'body')[0];
  for (const el of [...body.children].slice(FIRST_BLOCKS)) if (el.localName !== 'sectPr') el.remove();
  zip.file(at, new XMLSerializer().serializeToString(doc));
  return zip.generateAsync({ type: 'uint8array', compression: 'STORE' });
}

async function makeSmall(path) {
  const kind = kindOf(path), r = await window.api.readAhead(path, SMALL[kind] * MB);
  if (!r?.data) return null;
  let bytes = r.data;
  if (kind === 'docx') bytes = await startOfDocx(bytes);
  if (kind === 'text') {
    if (FileTypes.looksBinary(bytes)) return null;
    bytes = bytes.subarray(0, 6000);
  }
  // Drawn at its own size out of sight first, as it's measured there.
  const host = Object.assign(document.createElement('div'), { className: 'stage' });
  $('ahead').append(host);
  let drawn;
  try {
    drawn = await RENDERERS[kind](bytes, host, path, 0);
    const page = host.querySelector('.pv-page');
    if (!page) throw new Error('No page');
    for (const p of host.querySelectorAll('.pv-page')) if (p !== page) (p.closest('[data-slide-index]') || p).remove();
    if (kind === 'sheet') {
      await drawn.texts();
      for (const n of [0, 1]) if (drawn.parts()[n]) drawn.layOut(n);  // its rows are otherwise made once they're in view
    }
    if (kind === 'sheet') for (const row of [...page.querySelectorAll('.sheet-rows tr')].slice(24)) row.remove();
    // Out of sight, these would be skipped, and have no height to go by.
    for (const el of page.querySelectorAll('.sheet-rows, .text-block')) el.style.contentVisibility = 'visible';
    const width = kind === 'sheet' ? Math.min(page.offsetWidth, 620) : page.offsetWidth, height = page.offsetHeight, k = SMALL_WIDTH / width;
    const el = Object.assign(document.createElement('div'), { className: 'small', inert: true });
    el.ariaHidden = true;
    el.style.height = Math.min(SMALL_HEIGHT, Math.round(height * k)) + 'px';
    const paper = Object.assign(document.createElement('div'), { className: 'small-paper' });
    paper.style.cssText = `width: ${width}px; height: ${Math.ceil(SMALL_HEIGHT / k)}px; scale: ${k}`;
    el.append(paper);
    host.classList.remove('stage');
    paper.append(host);
    return { el, drop: () => drawn?.cleanup?.() };
  } catch (e) {
    host.remove();
    drawn?.cleanup?.();
    throw e;
  }
}

// Those not in the folder shown any more, past the few that are kept.
function forgetSmall() {
  small.queue = [];
  for (const [path, { drop, el }] of small.made) {
    if (small.made.size <= MAX_SMALL) return;
    if (el?.isConnected && browsing()) continue;
    small.made.delete(path);
    drop?.();
  }
}

function drawSmall(card) {
  small.queue.push(card);
  if (!small.running) runSmall();
}
async function runSmall() {
  small.running = true;
  while (small.queue.length) {
    const card = small.queue.shift(), path = card.thumbPath, time = await timeOf(path);
    let made = small.made.get(path);
    if (made && made.time !== time) { made.drop?.(); made = null; }
    if (!made) {
      while (!resting() && card.isConnected) await new Promise((r) => setTimeout(r, 60));
      if (!card.isConnected || !browsing()) continue;
      made = { time, ...await makeSmall(path).catch(() => null) };
    }
    small.made.delete(path);
    small.made.set(path, made);
    if (!made.el || !card.isConnected) continue;
    card.querySelector('.thumb').replaceChildren(made.el);
    card.classList.add('has-thumb', 'paper');
    // Scrolled through, a big folder gives back the ones furthest behind.
    for (const [old, { drop, el }] of small.made) {
      if (small.made.size <= MAX_SMALL) break;
      small.made.delete(old);
      const from = el?.closest('.card');
      if (from) {
        from.querySelector('.thumb').innerHTML = icon(iconOf(old));
        from.classList.remove('has-thumb', 'paper');
        thumbsSeen.observe(from);
      }
      drop?.();
    }
  }
  small.running = false;
}
