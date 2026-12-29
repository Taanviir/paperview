// The signature pad.

const pad = $('sign-pad');
const padCtx = pad.getContext('2d');
let padDirty = false;

function clearPad() {
  padCtx.clearRect(0, 0, pad.width, pad.height);
  usedPad(false);
}
// Says what the pad is for until there's something on it, and can clear it from then.
function usedPad(on) {
  padDirty = on;
  $('sign-hint').hidden = on;
  $('sign-clear').hidden = !on;
}

async function drawImageOnPad(src) {
  const img = await loadImage(src);
  clearPad();
  // Only pictures bigger than the pad are scaled down.
  const s = Math.min((pad.width * 0.95) / img.width, (pad.height * 0.95) / img.height, 1);
  const w = Math.round(img.width * s), h = Math.round(img.height * s);
  padCtx.drawImage(img, Math.round((pad.width - w) / 2), Math.round((pad.height - h) / 2), w, h);
  usedPad(true);
}

(function setupPad() {
  let last = null, mid = null;
  const pos = (e) => {
    const r = pad.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (pad.width / r.width), y: (e.clientY - r.top) * (pad.height / r.height) };
  };
  padCtx.lineCap = 'round';
  padCtx.lineJoin = 'round';
  pad.addEventListener('pointerdown', (e) => {
    pad.setPointerCapture(e.pointerId);
    last = mid = pos(e);
    padCtx.strokeStyle = '#1a2b6d';
    padCtx.lineWidth = 5;
    padCtx.beginPath();
    padCtx.arc(last.x, last.y, 2.5, 0, Math.PI * 2);
    padCtx.fillStyle = '#1a2b6d';
    padCtx.fill();
    usedPad(true);
  });
  pad.addEventListener('pointermove', (e) => {
    if (!last) return;
    const p = pos(e);
    const m = { x: (last.x + p.x) / 2, y: (last.y + p.y) / 2 };
    padCtx.beginPath();
    padCtx.moveTo(mid.x, mid.y);
    padCtx.quadraticCurveTo(last.x, last.y, m.x, m.y);
    padCtx.stroke();
    last = p;
    mid = m;
  });
  const end = () => (last = null);
  pad.addEventListener('pointerup', end);
  pad.addEventListener('pointercancel', end);
})();

// Crops the pad to the drawn area.
function trimmedPad() {
  const { width, height } = pad;
  const px = padCtx.getImageData(0, 0, width, height).data;
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (px[(y * width + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  const m = 6;
  x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m);
  x1 = Math.min(width - 1, x1 + m); y1 = Math.min(height - 1, y1 + m);
  const c = document.createElement('canvas');
  c.width = x1 - x0 + 1;
  c.height = y1 - y0 + 1;
  c.getContext('2d').drawImage(pad, x0, y0, c.width, c.height, 0, 0, c.width, c.height);
  return { png: c.toDataURL('image/png'), w: c.width, h: c.height };
}

// Places a signature picture at its own shape, 180px wide.
async function placeSignature(png) {
  const img = await loadImage(png);
  const w = 180;
  const { el } = addStamp({ kind: 'image', png, w, h: Math.round((w * img.height) / img.width) });
  el.animate([{ opacity: 0, scale: calm() ? 1 : 1.04 }, { opacity: 1, scale: 1 }], { duration: 180, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });  // put down on the page
}

// Saved signatures, initials and stamps show as pictures above the pad. A click places
// one as it was saved, never redrawn, so it stays sharp.
async function fillSaved() {
  const saved = await window.api.listSignatures().catch(() => []);
  $('sign-saved').replaceChildren(...saved.map(({ id, png }) => {
    const item = document.createElement('div');
    item.className = 'saved-sig';
    const use = document.createElement('button');
    use.type = 'button';
    use.title = 'Place this one';
    use.innerHTML = '<img alt="Saved signature">';
    use.querySelector('img').src = png;
    use.onclick = () => {
      $('sign-dialog').close();
      placeSignature(png);
    };
    const forget = document.createElement('button');
    forget.type = 'button';
    forget.className = 'forget';
    forget.title = 'Forget this one';
    forget.setAttribute('aria-label', 'Forget this signature');
    forget.innerHTML = icon('close');
    forget.onclick = async () => {
      await window.api.removeSignature(id);
      fillSaved();
    };
    item.append(use, forget);
    return item;
  }));
}

async function openSignature() {
  clearPad();
  await fillSaved();
  $('sign-dialog').returnValue = '';  // a dialog keeps its last answer, even when Esc closes it
  $('sign-dialog').showModal();
}

$('sign-clear').onclick = clearPad;
$('sign-load').onclick = () => $('sign-file').click();
$('sign-file').onchange = () => {
  const f = $('sign-file').files[0];
  if (!f) return;
  const reader = new FileReader();
  reader.onload = () => drawImageOnPad(reader.result).catch(() => toast('That picture can\'t be read.'));
  reader.readAsDataURL(f);
  $('sign-file').value = '';
};
$('sign-dialog').addEventListener('close', async () => {
  if ($('sign-dialog').returnValue !== 'place') return;
  const sig = padDirty && trimmedPad();
  if (!sig) return toast('Draw or load a signature first, or pick a saved one.');
  if ($('sign-remember').checked) window.api.addSignature(sig.png).catch(() => toast('The signature could not be kept for next time.'));
  placeSignature(sig.png);
});
