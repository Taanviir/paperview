// Saving signed copies and Export PDF.

// ---------- saving ----------

const paraIndexOf = (p) => Number([...p.classList].map((c) => c.match(/^pv-para-(\d+)$/)).find(Boolean)[1]);

// Finds the body paragraph a stamp should hang from: the last one that starts on the
// stamp's page above the stamp (outside tables if possible), else the first on the page.
// A paragraph carried over from the previous page is skipped, since Word measures from
// where it starts.
function anchorFor(stamp) {
  const page = stamp.page;
  const scale = scaleOf(page);
  const pr = page.getBoundingClientRect();
  const article = page.querySelector('article');
  const all = Array.from(page.querySelectorAll('article p.pv-para'))
    .filter((p) => !p.closest('svg') && docEl.querySelector('p.pv-para-' + paraIndexOf(p)) === p);
  const plain = all.filter((p) => !p.closest('table'));
  // With only tables on the page, the cell the stamp is in goes before the others.
  const centre = pr.left + (stamp.x + (stamp.w || stamp.el.offsetWidth) / 2) * scale;
  const inCell = all.filter((p) => {
    const cell = p.closest('td')?.getBoundingClientRect();
    return cell && cell.left <= centre && centre < cell.right;
  });
  const candidates = plain.length ? plain : inCell.length ? inCell : all;
  if (!candidates.length) return null;
  const tops = candidates.map((p) => (p.getBoundingClientRect().top - pr.top) / scale);
  let k = 0;
  tops.forEach((t, i) => { if (t <= stamp.y) k = i; });
  const p = candidates[k];
  // Word places it across from where the column's text starts, or the cell's in a table,
  // and down from above the paragraph's space before, not from its text.
  const cell = p.closest('td');
  const column = cell || article;
  const left = (column.getBoundingClientRect().left - pr.left) / scale + (cell ? parseFloat(getComputedStyle(cell).paddingLeft) : 0);
  const before = parseFloat(getComputedStyle(p).marginTop) || 0;
  return { paraIndex: paraIndexOf(p), x: stamp.x - left, y: stamp.y - tops[k] + before };
}

function collectStamps() {
  if (state.selected) stopEditing(state.selected);
  return state.stamps.map((s) => {
    const img = s.kind === 'text' ? textToPng(s) : { png: s.png, w: s.w, h: s.h };
    const a = anchorFor(s);
    if (!a) throw new Error('Could not find a paragraph to attach an item to on one of the pages.');
    return { ...a, ...img };
  });
}

async function saveDocx() {
  if (!state.path) return;
  let stamps;
  try {
    stamps = collectStamps();
  } catch (e) {
    return toast(e.message, 5000);
  }
  if (!stamps.length) return toast('Nothing to save yet. Add a signature or text first.');
  const target = await window.api.saveDialog(withoutExt(state.path) + ' (signed).docx', 'docx');
  if (!target) return;
  try {
    const out = await DocxEdit.applyStamps(state.data, stamps, { JSZip, DOMParser, XMLSerializer });
    await window.api.writeFile(target, out);
  } catch (e) {
    console.error(e);
    return toast('Saving failed: ' + e.message, 5000);
  }
  state.stamps = [];
  updateTools();
  await openPath(target);
  toast('Saved ' + baseName(target));
}

const loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = src;
});

// Draws the items onto the picture at its full resolution.
async function saveImage() {
  if (state.selected) stopEditing(state.selected);
  if (!state.stamps.length) return toast('Nothing to save yet. Add a signature or text first.');
  const page = pages()[0];
  const ext = ['jpg', 'jpeg', 'webp'].includes(extOf(state.path)) ? extOf(state.path) : 'png';
  const target = await window.api.saveDialog(withoutExt(state.path) + ' (signed).' + ext, ext);
  if (!target) return;
  try {
    // Drawn from the picture on screen, which holds its full pixels. A drawing (SVG) has
    // none of its own, so it's saved at twice the size shown.
    const img = page.querySelector('img');
    const svg = extOf(state.path) === 'svg';
    const width = svg ? page.offsetWidth * 2 : img.naturalWidth;
    const height = svg ? page.offsetHeight * 2 : img.naturalHeight;
    const k = width / page.offsetWidth;
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, width, height);
    for (const s of state.stamps) {
      const { png, w, h } = s.kind === 'text' ? textToPng(s) : s;
      ctx.drawImage(await loadImage(png), s.x * k, s.y * k, w * k, h * k);
    }
    const type = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
    const blob = await new Promise((resolve) => c.toBlob(resolve, type, 0.95));
    await window.api.writeFile(target, new Uint8Array(await blob.arrayBuffer()));
  } catch (e) {
    console.error(e);
    return toast('Saving failed: ' + e.message, 5000);
  }
  state.stamps = [];
  updateTools();
  await openPath(target, false, 0);  // the turn is saved in the picture now
  toast('Saved ' + baseName(target));
}

function save() {
  if (editActive()) return window.api.editDo('save');
  if (state.kind === 'docx') saveDocx();
  else if (state.kind === 'pdf') savePdf();
  else if (state.kind === 'image') saveImage();
  else if (state.kind === 'pptx') toast('Presentations can be saved with Export PDF.');
  else if (state.path) toast('Spreadsheets, text files and web pages are for reading only.');
}

// Runs work (printing or Export PDF) with the pages at full size and all drawn, then puts
// the view back. Drawing a long PDF takes a while, and another file may be open by then.
async function withPagesForPrint(work) {
  if (state.selected) stopEditing(state.selected);
  select(null);
  const { zoom, view } = state;
  const scroll = viewer.scrollTop;
  const seq = openSeq;
  applyZoom(1);
  try {
    await busy(Promise.resolve(view?.beforePrint?.()));
    if (seq !== openSeq) throw new Error('another file was opened meanwhile.');
    await work();
  } finally {
    if (seq === openSeq) {
      view?.afterPrint?.();
      applyZoom(zoom);
      viewer.scrollTop = scroll;
    }
  }
}

async function exportPdf() {
  if (!state.path || !CAN[state.kind].print) return;
  if (state.kind === 'html' && !webShown()) return toast('Show the page first (Ctrl+Shift+V).');
  const name = withoutExt(state.path) + (state.kind === 'pdf' ? ' (copy).pdf' : '.pdf');
  const target = await window.api.saveDialog(name, 'pdf');
  if (!target) return;
  try {
    if (state.kind === 'html') await window.api.webPdf(target);
    else await withPagesForPrint(async () => {
      const first = pages()[0];
      const height = parseFloat(getComputedStyle(first).minHeight) || first.offsetHeight;
      await window.api.printPdf(target, { width: first.offsetWidth / 96, height: height / 96 });
    });
    toast('Exported ' + baseName(target));
  } catch (e) {
    toast('PDF export failed: ' + e.message, 5000);
  }
}
