// Saving signed copies and Export PDF.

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

const saySaved = (target, more = '') => toast(`Saved ${baseName(target)} in ${baseName(dirName(target)) || dirName(target)}.${more}`, more ? 7000 : 4000);

// leaving: another file comes next, so the copy isn't opened.
async function saveDocx({ leaving } = {}) {
  let stamps;
  try {
    stamps = collectStamps();
  } catch (e) {
    return toast(e.message, 5000);
  }
  if (!stamps.length) return toast('Nothing to save yet. Add a signature or text first.');
  const target = await askWhere(withoutExt(state.path) + ' (signed).docx', 'docx');
  if (!target) return;
  let still;
  try {
    still = await writeCopy(async () => window.api.writeFile(target, await DocxEdit.applyStamps(state.data, stamps, { JSZip, DOMParser, XMLSerializer })));
  } catch (e) {
    console.error(e);
    return toast('Saving failed: ' + plainError(e), 5000);
  }
  if (still) {
    clearItems();
    updateTools();
    if (!leaving) await openPath(target);
  }
  saySaved(target);
}

const loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = src;
});

// A picture's page at its full size, with the items on it. view: what renderImage returned, which
// has all its pixels, though the screen may not show them. A drawing (SVG) has none of its own, so it's twice the size shown.
async function drawPicture(page, view, path, stamps) {
  const img = await view.whole();
  const svg = extOf(path) === 'svg';
  const [w, h] = [parseFloat(page.style.width), parseFloat(page.style.height)];
  const c = document.createElement('canvas');
  c.width = svg ? w * 2 : img.naturalWidth;
  c.height = svg ? h * 2 : img.naturalHeight;
  const k = c.width / w;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, c.width, c.height);
  for (const s of stamps) {
    const { png, w, h } = s.kind === 'text' ? textToPng(s) : s;
    ctx.drawImage(await loadImage(png), s.x * k, s.y * k, w * k, h * k);
  }
  return c;
}

// The open picture is copied as it shows: turned, and with what was added to it.
async function copyImage(path) {
  const host = document.createElement('div');
  const shown = path === state.path && state.kind === 'image';
  let view = state.view;
  if (shown && state.selected) stopEditing(state.selected);
  try {
    await busy((async () => {
      if (!shown) {
        const bytes = await readPreview(path);
        if (!bytes) throw new Error('This picture is too large to copy, or can no longer be read.');
        view = await renderImage(bytes, host, path, 0);
      }
      const c = await drawPicture(shown ? pages()[0] : host.querySelector('.pv-page'), view, path, shown ? state.stamps : []);
      const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('This picture is too large to copy.');
      await window.api.copyImage(new Uint8Array(await blob.arrayBuffer()));
    })());
  } finally {
    if (!shown && view !== state.view) view?.cleanup();
  }
  toast('Image copied.', 1500);
}

async function saveImage({ leaving } = {}) {
  if (state.selected) stopEditing(state.selected);
  if (!state.stamps.length && !state.rotation) return toast('Nothing to save yet. Add a signature or text first.');
  const page = pages()[0];
  const ext = isHeic(state.path) ? 'jpg' : ['jpg', 'jpeg', 'webp'].includes(extOf(state.path)) ? extOf(state.path) : 'png';
  const target = await askWhere(withoutExt(state.path) + (state.stamps.length ? ' (signed).' : ' (turned).') + ext, ext);
  if (!target) return;
  let still;
  try {
    still = await writeCopy(async () => {
      const c = await drawPicture(page, state.view, state.path, state.stamps);
      const type = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
      const blob = await new Promise((resolve) => c.toBlob(resolve, type, 0.95));
      if (!blob) throw new Error('this picture is too large.');
      await window.api.writeFile(target, new Uint8Array(await blob.arrayBuffer()));
    });
  } catch (e) {
    console.error(e);
    return toast('Saving failed: ' + plainError(e), 5000);
  }
  if (still) {
    clearItems();
    updateTools();
    if (!leaving) await openPath(target, false, 0);  // the turn is saved in the picture now
  }
  saySaved(target);
}

function save(how) {
  if (editActive()) return window.api.editDo('save');
  if (pageTools.on) return savePages(how);
  if (state.kind === 'docx') return saveDocx(how);
  if (state.kind === 'pdf') return savePdf(null, how);
  if (state.kind === 'image') return saveImage(how);
  if (state.kind === 'pptx' && state.stamps.length) return exportPdf();
  if (state.path) toast(state.kind === 'pptx' ? 'Nothing to save yet. Add a signature or text first.' : canEdit() ? 'Nothing to save. Press Ctrl+E to edit this file.' : 'This kind of file is for reading only.');
}

// Runs work (printing or Export PDF) with the pages at full size and all drawn, then puts
// the view back. Drawing a long PDF takes a while, and another file may be open by then.
async function withPagesForPrint(work) {
  select(null);
  const { zoom, view } = state;
  const scroll = viewer.scrollTop;
  const seq = openSeq;
  applyZoom(1);
  try {
    await busy(view?.beforePrint?.());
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

// An email has no pages of its own, so it gets those of A4.
const pageHeight = (first) => (state.kind === 'mail' ? first.offsetWidth * Math.SQRT2 : parseFloat(getComputedStyle(first).minHeight) || first.offsetHeight);
async function exportPdf() {
  if (!state.path || !CAN[state.kind].print) return;
  if (state.kind === 'html' && !webShown()) return toast('Show the page first (Ctrl+Shift+V).');
  const name = withoutExt(state.path) + (state.kind === 'pdf' ? ' (copy).pdf' : '.pdf');
  const target = await askWhere(name, 'pdf');
  if (!target) return;
  try {
    if (state.kind === 'html') await window.api.webPdf(target);
    else await withPagesForPrint(async () => {
      const first = pages()[0];
      const height = pageHeight(first);
      await window.api.printPdf(target, { width: first.offsetWidth / 96, height: height / 96 });
    });
    // Slides have no other way to be saved, so what was added is kept now.
    if (state.kind === 'pptx') { state.exported = true; updateTools(); }
    saySaved(target, pdfPasswords.has(state.path) ? ' It opens without the password.' : '');
  } catch (e) {
    toast('PDF export failed: ' + plainError(e), 5000);
  }
}
