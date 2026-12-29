// A PDF's own form fields, filled in right on the page. PDF.js makes the inputs and writes what's in
// them into the PDF; here are undo, what's not saved yet, and the letters its fonts don't have.

const FILL = [0x100, 0x20];  // the permissions to fill in fields, in a PDF that is locked otherwise

// pdfjs: the library. doc: its PDF.
function pdfForm(pdfjs, doc) {
  const kept = doc.annotationStorage;  // what was filled in, by the id of the field's box
  const boxes = new Map();  // by id, those on the pages drawn so far: { data, el }
  const rects = new Map();  // by id, where each note, link or button is on its page
  const layers = [];
  const undo = [];  // what was filled in before each change
  let was = new Map();  // and at the last one
  let typing = false, on = false, locked = false, fields = null;

  // Whether there are any.
  const ready = Promise.all([doc.getFieldObjects(), doc.getPermissions()]).then(([all, may]) => {
    fields = all;
    locked = Boolean(may) && !FILL.some((flag) => may.has(flag));
    return Boolean(all);
  }).catch((e) => { console.warn(e); return false; });

  const now = () => new Map([...(kept.serializable.map || [])].map(([id, v]) => [id, { ...v }]));

  // What a box holds: the text, the option or options, or whether it's ticked.
  function valueOf(id, filled) {
    const v = filled.get(id)?.value, data = boxes.get(id)?.data;
    if (v !== undefined || !data) return v;
    if (data.checkBox) return data.exportValue === data.fieldValue;
    if (data.radioButton) return data.buttonValue !== null && data.fieldValue === data.buttonValue;
    return data.fieldValue;
  }
  const flat = (v) => JSON.stringify(Array.isArray(v) ? v : [v || '']);
  const different = (a, b) => [...new Set([...a.keys(), ...b.keys()])].filter((id) => flat(valueOf(id, a)) !== flat(valueOf(id, b)));

  // Boxes of one field are on several pages, and undo changes them too, so the page follows what's kept.
  function show() {
    const filled = now();
    for (const [id, { el, data }] of boxes) {
      const v = valueOf(id, filled);
      if (data.checkBox || data.radioButton) {
        el.checked = Boolean(v);
        showTick(el);
      } else if (el.matches('select')) {
        const picked = [v ?? []].flat();
        if (flat([...el.selectedOptions].map((o) => o.value).filter((o) => o.trim())) === flat(picked)) continue;
        for (const o of el.options) o.selected = picked.includes(o.value);
        if (!picked.length) el.selectedIndex = -1;
      } else if (el.value !== (v || '')) el.value = v || '';
    }
  }

  // The PDF has a drawing of each tick box ticked, and one of it empty.
  function showTick(el) {
    for (const c of el.parentNode?.querySelectorAll('[data-canvas-name]') || []) c.hidden = (c.dataset.canvasName === 'checked') !== el.checked;
  }

  // Puts drawings of fields that a page came with under their inputs, and the others, such as those of
  // buttons, on the page. canvas: the page's, at viewport. drawings: by id, a canvas or several.
  function dress(canvas, viewport, drawings) {
    const ctx = canvas.getContext('2d');
    for (const [id, drawing] of drawings) {
      const el = boxes.get(id)?.el, rect = rects.get(id), all = [drawing].flat();
      if (el) {
        const box = el.parentNode;
        box.querySelectorAll('canvas').forEach((c) => c.remove());
        box.prepend(...all);
        box.classList.add('drawn');
        showTick(el);
      } else if (rect) {
        ctx.save();
        ctx.setTransform(...viewport.transform);
        ctx.translate(rect[0], rect[3]);
        ctx.scale(1, -1);
        ctx.drawImage(all[0], 0, 0, rect[2] - rect[0], rect[3] - rect[1]);
        ctx.restore();
      }
    }
  }

  // Typing in a field is one change, until the field is left or Enter is pressed.
  function changed(e) {
    const tick = /^(checkbox|radio)$/.test(e.target.type);
    if (tick && e.type === 'input') return;  // PDF.js keeps it at the change event, which comes next
    if (!typing) undo.push(Object.assign(was, { left: performance.now() }));
    undone.length = 0;
    typing = true;
    show();
    if (e.type === 'change') stop();
    updateTools();
  }
  function stop() {
    if (!typing) return;
    typing = false;
    was = now();
    if (!different(was, undo.at(-1)).length) undo.pop();
    updateTools();
  }
  function takeBack() {
    stop();
    const to = undo.pop();
    if (!to) return;
    undone.push({ fields: was });
    fill(to);
  }
  // Redo.
  function putBack(to) {
    stop();
    undo.push(Object.assign(was, { left: performance.now() }));
    fill(to);
  }
  function fill(to) {
    const [first] = different(was, to);
    for (const id of was.keys()) kept.remove(id);
    for (const [id, v] of to) kept.setValue(id, { ...v });
    was = now();
    show();
    boxes.get(first)?.el.scrollIntoView({ block: 'nearest' });
    updateTools();
  }

  async function addTo(v) {
    if (!(await ready)) return;
    const all = await v.page.getAnnotations({ intent: 'display' });
    for (const a of all) if (a.rect) rects.set(a.id, a.rect);
    // Not signatures, and not buttons, which run scripts. The canvas has those.
    const ours = all.filter((a) => a.subtype === 'Widget' && ['Tx', 'Ch', 'Btn'].includes(a.fieldType) && !a.pushButton);
    if (!ours.length) return;
    // A form, so that a radio button only rules out others of its own PDF.
    const layer = document.createElement('form');
    layer.className = 'pv-form';
    layer.inert = !on;
    const annotations = ours.map((a) => ({ ...a, textContent: null }));  // else it's shown instead of what was filled in
    await new pdfjs.AnnotationLayer({ div: layer, page: v.page, viewport: v.viewport.clone({ dontFlip: true }), linkService: {}, annotationStorage: kept })
      .render({ annotations, renderForms: true, fieldObjects: fields });
    for (const data of annotations) {
      const el = layer.querySelector(`[data-element-id="${data.id}"]`);
      if (!el) continue;
      boxes.set(data.id, { data, el });
      el.dir = 'auto';
      if (!data.comb) el.style.textAlign ||= 'left';  // as it's saved, also from right to left
      el.title = data.alternativeText || '';
      el.spellcheck = false;
      el.autocomplete = 'off';
    }
    layer.addEventListener('input', changed);
    layer.addEventListener('change', changed);
    layer.addEventListener('focusout', stop);
    layer.addEventListener('submit', (e) => e.preventDefault());
    layer.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.target.blur();
    });
    layers.push(layer);
    if (!typing) was = now();  // PDF.js notes the state of radio buttons as it makes them
    show();
    v.el.append(layer);
  }

  // The PDF with the fields filled in. bytes: as it was.
  async function save(bytes) {
    stop();
    const filled = now(), out = await doc.saveDocument();
    if ([...filled.keys()].some((id) => !boxes.has(id))) {
      for (let i = 1; i <= doc.numPages; i++) {
        for (const data of await (await doc.getPage(i)).getAnnotations()) if (!boxes.has(data.id)) boxes.set(data.id, { data, el: document.createElement('input') });
      }
    }
    const texts = [...filled.keys()].filter((id) => {
      const { data } = boxes.get(id) || {};
      return data && (data.fieldType === 'Tx' || data.combo) && !data.password && String(valueOf(id, filled) || '').trim();
    });
    if (!texts.length) return out;
    const lib = await import(NODE_MODULES + 'pdf-lib/dist/pdf-lib.esm.min.js');
    const load = (b) => lib.PDFDocument.load(b, { updateMetadata: false });
    let pdf;
    try {
      pdf = await load(out);
    } catch (e) {
      if (!isLocked(e)) throw e;
      return out;
    }
    const blank = PdfFields.blankFields(lib, pdf, texts);
    if (!blank.length) return out;
    for (const id of blank) {
      const { data } = boxes.get(id), value = [valueOf(id, filled)].flat()[0];
      const text = data.combo ? data.options.find((o) => o.exportValue === value)?.displayValue ?? value : value;
      await PdfFields.setPicture(lib, pdf, id, {
        png: fieldPicture(data, text), turn: data.rotation, fill: data.backgroundColor, line: data.borderColor, lineWidth: data.borderStyle?.width,
      });
    }
    if (!PdfFields.drawnByOthers(lib, await load(bytes))) PdfFields.keepPictures(lib, pdf);
    return pdf.save();
  }

  return {
    ready,
    addTo,
    dress,
    save,
    takeBack,
    putBack,
    filled: () => [...now()],
    changed: () => undo.length > 0,
    lastChange: () => undo.at(-1)?.left ?? -1,
    typing: () => typing,
    saved: () => { undo.length = undone.length = 0; },
    // Fields only take input while the file is what the window shows, by itself.
    allow(yes) {
      if (on === (yes && !locked)) return;
      on = yes && !locked;
      for (const layer of layers) layer.inert = !on;
      if (on) show();
    },
  };
}

const fieldsChanged = () => Boolean(state.view?.form?.changed());

// Ctrl+Z. While typing in a field, it takes back the typing, which the browser does. Returns true if it was used.
function undoField(el) {
  const form = state.view?.form;
  if (!form?.changed() || showing() !== 'file' || $('doc-list').contains(el)) return false;
  if (el?.closest('.pv-form') ? form.typing() : el?.isContentEditable || el?.matches('input, textarea, select')) return false;
  form.takeBack();
  return true;
}

// What a field says, as a PNG the size of its box, at 4x so it stays sharp when printed.
// data: what PDF.js knows of the field.
function fieldPicture(data, text) {
  const [x1, y1, x2, y2] = data.rect, turned = data.rotation % 180;
  const w = Math.abs(turned ? y2 - y1 : x2 - x1), h = Math.abs(turned ? x2 - x1 : y2 - y1);
  const k = Math.min(4, Math.sqrt(8e6 / (w * h)));
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * k);
  c.height = Math.ceil(h * k);
  const ctx = c.getContext('2d');
  ctx.scale(c.width / w, c.height / h);
  const { fontSize, fontColor, fontName = '' } = data.defaultAppearanceData || {};
  const pad = 2 + (data.borderStyle?.width || 0), wide = w - 2 * pad, tall = h - 2 * pad, LINE = 1.35;
  const style = (/ital|obli/i.test(fontName) ? 'italic ' : '') + (/bold/i.test(fontName) ? 'bold ' : '');
  const font = (size) => (ctx.font = `${style}${size}px sans-serif`);
  const width = (s) => ctx.measureText(s).width;
  // A word wider than the field goes on in the next line.
  const wrap = (line) => {
    const lines = [''];
    for (const word of line.split(/(?<=\s)/)) {
      if (width(lines.at(-1) + word.trimEnd()) <= wide) { lines[lines.length - 1] += word; continue; }
      if (lines.at(-1)) lines.push('');
      for (const ch of word) width(lines.at(-1) + ch) > wide && lines.at(-1) ? lines.push(ch) : (lines[lines.length - 1] += ch);
    }
    return lines;
  };
  const linesOf = () => (data.multiLine ? text.split(/\r\n?|\n/).flatMap(wrap) : [text.replace(/[\r\n]+/g, ' ')]);
  // A size of 0 is for the program to choose: as large as fits.
  let size = fontSize || (data.multiLine ? 12 : Math.min(tall / LINE, 24));
  font(size);
  while (!fontSize && size > 4 && (linesOf().length * size * LINE > tall + 1 || (!data.multiLine && width(text) > wide))) font((size -= 0.5));
  ctx.fillStyle = fontColor ? `rgb(${[...fontColor].join(' ')})` : '#000';
  ctx.textBaseline = 'middle';
  ctx.direction = /^[^\p{L}]*[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}]/u.test(text) ? 'rtl' : 'ltr';
  if (data.comb && data.maxLen) {
    ctx.textAlign = 'center';
    [...text].forEach((ch, i) => ctx.fillText(ch, (w / data.maxLen) * (i + 0.5), h / 2));
  } else {
    const side = data.textAlignment || 0;
    ctx.textAlign = ['left', 'center', 'right'][side];
    linesOf().forEach((line, i) => ctx.fillText(line.trimEnd(), [pad, w / 2, w - pad][side], data.multiLine ? pad + size * LINE * (i + 0.5) : h / 2));
  }
  return DocxEdit.dataUrlBytes(c.toDataURL('image/png'));
}
