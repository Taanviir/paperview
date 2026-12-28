// Editing a PDF (Ctrl+E): a bar of tools over it. Click its text to change it or an empty spot to add some; the
// other tools draw, cover, mark and link, and make fields to fill in. What they make are items, as in stamps.js.

const HINTS = {
  text: 'Click any text to change it, or an empty spot to write there.',
  pen: 'Draw with the mouse. Pick Text when you\'re done.',
  line: 'Drag from one end to the other.', arrow: 'Drag to where the arrow should point.',
  rect: 'Drag to draw a box.', ellipse: 'Drag to draw a circle.',
  cover: 'Drag over what should go. It\'s taken out of the saved copy, not only covered.',
  highlight: 'Select text to highlight it.', underline: 'Select text to underline it.', strike: 'Select text to strike it out.',
  link: 'Drag over what should be a link, then say where it goes.', field: 'Drag where the field should be.',
};
const DRAGGED = ['pen', 'line', 'arrow', 'rect', 'ellipse', 'cover', 'link', 'field'];

const PLAIN_TEXT = { fontSize: 12, color: '#111111', font: '', bold: false, italic: false, align: '' };
// The style of the last item is the style of the next.
const pdfEdit = { on: false, tool: 'text', text: { ...PLAIN_TEXT, ...readJson('textStyle') }, style: { line: '#e5242a', lineWidth: 2, outline: true, fill: '', cover: '#ffffff' }, mark: { highlight: '#ffd633', underline: '#e5242a', strike: '#e5242a' }, over: null };

function readJson(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

async function startPdfEdit(tool = 'text') {
  if (state.kind !== 'pdf' || showing() !== 'file') return;
  if (pdfEdit.on) return pickTool(tool);
  const { view } = state;
  // What's added to a locked one can still be exported.
  if (await view.locked()) {
    if (state.view === view && showing() === 'file' && !compare) showMarkBar(true);
    return toast('This PDF is locked, so its own text stays as it is. What you add goes along in Export PDF.', 6000);
  }
  if (state.view !== view || showing() !== 'file' || compare) return;
  closeFind();
  pdfEdit.on = true;
  document.body.classList.add('pdf-editing');
  showMarkBar(false);
  stopReading();
  select(null);
  pickTool(tool);
  updateTools();
}

function endPdfEdit() {
  if (!pdfEdit.on) return;
  pdfEdit.on = false;
  select(null);
  pickTool('text');
  pointOut(null);
  showReplace(false);
  document.body.classList.remove('pdf-editing');
  updateTools();
}
const togglePdfEdit = () => (pdfEdit.on ? endPdfEdit() : marking() ? showMarkBar(false) : startPdfEdit());

function pickTool(tool) {
  pdfEdit.tool = tool;
  document.body.classList.toggle('dragging-out', pdfEdit.on && DRAGGED.includes(tool));
  document.body.classList.toggle('mark-text', pdfEdit.on && MARKS.includes(tool));
  for (const b of $('pdf-tools').querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', b.dataset.tool === tool);
  // One that's in a menu shows on its button, which keeps the last one.
  for (const b of $('pdf-tools').querySelectorAll('[data-menu]')) {
    const picked = $(b.dataset.menu).querySelector(`[data-tool="${tool}"]`);
    b.setAttribute('aria-pressed', Boolean(picked));
    if (picked) b.innerHTML = picked.firstElementChild.innerHTML;
    for (const o of $(b.dataset.menu).children) o.setAttribute('aria-checked', o === picked);
  }
  if (tool !== 'text') {
    select(null);
    pointOut(null);
  }
  showItemBar();
}

// ---------- the bar for the selected item ----------

// Without one, it has what the next item of the picked tool will look like.
function showItemBar() {
  const s = state.selected, tool = pdfEdit.on && !s ? pdfEdit.tool : null;
  const text = s?.kind === 'text' || tool === 'text', mark = MARKS.includes(s?.kind) || MARKS.includes(tool);
  const cover = s?.shape === 'cover' || tool === 'cover';
  const drawn = cover || DRAWN.includes(s?.kind) || ['pen', 'line', 'arrow', 'rect', 'ellipse'].includes(tool);
  const filled = s ? s.kind === 'box' : tool === 'rect' || tool === 'ellipse';
  $('text-bar').hidden = !s && (!tool || !$('replace-row').hidden);
  $('pdf-hint').hidden = !pdfEdit.on || (Boolean(s) && s.kind !== 'box');
  $('pdf-hint').textContent = s ? 'Click inside to write on it.' : HINTS[pdfEdit.tool];
  $('text-only').hidden = !text;
  $('shape-only').hidden = !drawn && !(mark && pdfEdit.on);
  $('shape-lines').hidden = mark || cover;
  $('shape-inside').hidden = $('shape-outline').hidden = !drawn || !filled || cover;
  $('link-only').hidden = s?.kind !== 'link';
  $('field-only').hidden = s?.kind !== 'field';
  $('note-only').hidden = !(s && (s.kind === 'note' || MARKS.includes(s.kind)));
  $('btn-every').hidden = pages().length < 2 || !['text', 'image'].includes(s?.kind) || Boolean(s.replaces);
  if (s && !$('note-only').hidden) $('note-text').value = s.note || '';
  if (text) {
    const t = s || pdfEdit.text;
    $('text-size').value = Math.round(t.fontSize * 10) / 10;
    $('text-color').value = t.color;
    showInk();
    showFont(t);
    $('text-bold').setAttribute('aria-pressed', Boolean(t.bold ?? t.own?.bold));
    $('text-italic').setAttribute('aria-pressed', Boolean(t.italic ?? t.own?.italic));
    for (const b of $('text-align').children) b.setAttribute('aria-pressed', (t.align || (s && readsLeft(s.text) ? 'right' : 'left')) === b.dataset.align);
  }
  if (drawn || mark) {
    const look = s || pdfEdit.style;
    $('shape-line').value = mark ? s?.color || markColor(s?.kind || tool) : cover ? (s ? s.fill : look.cover) : look.line || '#e5242a';
    $('shape-width').value = look.lineWidth ?? 2;
    $('shape-outlined').checked = look.outline !== false;
    $('shape-line').disabled = $('shape-width').disabled = !$('shape-outline').hidden && look.outline === false;
    $('shape-filled').checked = Boolean(look.fill);
    $('shape-fill').value = look.fill || '#ffffff';
    $('shape-fill').disabled = !look.fill;
  }
  if (s?.kind === 'link') $('link-to').value = s.toPage ? String(s.toPage) : s.url || '';
  if (s?.kind === 'field') {
    $('field-kind').value = s.field;
    $('field-name').value = s.name;
    $('field-options').value = (s.options || []).join(', ');
    $('field-options').hidden = s.field !== 'list';
    $('field-needed').checked = Boolean(s.needed);
  }
}
const markColor = (kind) => pdfEdit.mark[kind] || '';

// Changes the selected item, or what the next one will be like.
function restyle(change, key = null) {
  const s = state.selected;
  if (!s) return;
  if (s.kind === 'text' && !s.replaces) keepStyle(change);
  if (s.kind === 'text' && s.textEl.isContentEditable) s.text = s.textEl.innerText.replace(/\n$/, '');
  changeItems(() => {
    Object.assign(s, change);
    if (s.kind === 'text') dressText(s);
    if (MARKS.includes(s.kind)) s.el.style.setProperty('--mark', s.color);
    place(s);
  }, key);
  showItemBar();
}

function keepStyle(change) {
  for (const k of Object.keys(PLAIN_TEXT)) if (change[k] !== undefined) pdfEdit.text[k] = change[k];
  localStorage.setItem('textStyle', JSON.stringify(pdfEdit.text));
}
function restyleText(change, key) {
  if (state.selected) return restyle(change, key);
  keepStyle(change);
  showItemBar();
}

const COMMON_FONTS = ['Arial', 'Calibri', 'Cambria', 'Courier New', 'Georgia', 'Times New Roman', 'Verdana', 'Liberation Sans', 'Liberation Serif', 'Liberation Mono', 'DejaVu Sans', 'Noto Sans', 'Noto Serif'];
let fontsListed = null;
// All fonts of this computer, the usual ones first. Asked for once the list is about to be used.
const listFonts = () => (fontsListed ||= (async () => {
  const all = [...new Set((await queryLocalFonts().catch(() => [])).map((f) => f.family))].sort((a, b) => a.localeCompare(b));
  const usual = COMMON_FONTS.filter((n) => (all.length ? all.includes(n) : isHere(n)));
  const group = (label, names) => {
    const el = Object.assign(document.createElement('optgroup'), { label });
    el.append(...names.map((n) => Object.assign(new Option(n, n), { style: `font-family: "${fontName(n)}"` })));
    return el;
  };
  $('text-font').append(group('Usual', usual), group('All fonts', all.filter((n) => !usual.includes(n))));
  if (state.selected?.kind === 'text') showFont(state.selected);
})());
function showFont(s) {
  const pick = $('text-font');
  pick.options[0].textContent = s.own ? `As it was${s.own.name ? ` (${s.own.name})` : ''}` : 'Standard';
  if (s.font && ![...pick.options].some((o) => o.value === s.font)) pick.append(new Option(s.font, s.font));
  pick.value = s.font || '';
}

$('text-font').addEventListener('pointerdown', listFonts);
$('text-font').addEventListener('focus', listFonts);
$('text-font').onchange = () => restyleText({ font: $('text-font').value });
// Only what is a size yet: the first digit of 12 isn't.
$('text-size').addEventListener('input', () => {
  const fontSize = Number($('text-size').value), at = $('text-size').value;
  if (!(fontSize >= 4 && fontSize <= 200)) return;
  restyleText({ fontSize, line: undefined }, 'size');
  if ($('text-size').value !== at) $('text-size').value = at;
});
$('text-color').addEventListener('input', () => restyleText({ color: $('text-color').value }, 'color'));
for (const [id, key] of [['text-bold', 'bold'], ['text-italic', 'italic']]) $(id).onclick = () => {
  const s = state.selected || pdfEdit.text;
  restyleText({ [key]: !(s[key] ?? s.own?.[key]) });
};
for (const b of $('text-align').children) b.onclick = () => restyleText({ align: b.dataset.align });
// So that typing goes on after a button is pressed.
$('text-only').addEventListener('mousedown', (e) => e.target.closest('button') && e.preventDefault());

function shapeStyle(change, key) {
  Object.assign(pdfEdit.style, change);
  restyle(change, key);
  showItemBar();
}
$('shape-line').addEventListener('input', () => {
  const color = $('shape-line').value, mark = MARKS.find((m) => m === (state.selected?.kind || pdfEdit.tool));
  if (state.selected?.shape === 'cover' || (!state.selected && pdfEdit.tool === 'cover')) {
    pdfEdit.style.cover = color;
    return restyle({ fill: color }, 'line');
  }
  if (!mark) return shapeStyle({ line: color }, 'line');
  pdfEdit.mark[mark] = color;
  restyle({ color }, 'line');
});
$('shape-width').addEventListener('input', () => shapeStyle({ lineWidth: Math.min(40, Math.max(0.5, Number($('shape-width').value) || 1)) }, 'width'));
// One of the two always shows, or there would be nothing to see.
$('shape-outlined').onchange = () => shapeStyle({ outline: $('shape-outlined').checked, ...(!$('shape-outlined').checked && { fill: $('shape-fill').value }) });
$('shape-filled').onchange = () => shapeStyle({ fill: $('shape-filled').checked ? $('shape-fill').value : '', ...(!$('shape-filled').checked && { outline: true }) });
$('shape-fill').addEventListener('input', () => shapeStyle({ fill: $('shape-fill').value }, 'fill'));

// An address, an email address, or the number of a page.
function linkTo(text) {
  const t = text.trim(), n = Number(t);
  if (/^\d+$/.test(t)) return n >= 1 && n <= pages().length ? { toPage: n, url: '' } : null;
  if (/^[^\s@/:]+@[^\s@/]+\.[^\s@/]+$/.test(t)) return { url: 'mailto:' + t, toPage: 0 };
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(t) && !/^[\w.-]+:\d/.test(t) ? t : 'https://' + t);
    return /^(https?|mailto|tel):$/.test(url.protocol) && (url.hostname.includes('.') || url.hostname === 'localhost' || !/^http/.test(url.protocol)) ? { url: url.href, toPage: 0 } : null;
  } catch { return null; }
}
$('link-to').addEventListener('input', () => {
  const to = linkTo($('link-to').value), s = state.selected;
  $('link-to').classList.toggle('wrong', !to && Boolean($('link-to').value.trim()));
  if (s?.kind === 'link') changeItems(() => Object.assign(s, to || { url: '', toPage: 0 }), 'link');
});
$('link-to').addEventListener('keydown', (e) => { if (e.key === 'Enter' && linkTo($('link-to').value)) select(null); });

$('field-kind').onchange = () => {
  const field = $('field-kind').value, s = state.selected;
  restyle({ field, ...(field === 'tick' && s?.w > 40 && { w: 18, h: 18 }), ...(field === 'list' && !s?.options?.length && { options: ['One', 'Two'] }) });
};
$('field-name').addEventListener('input', () => {
  const s = state.selected;
  if (s?.kind === 'field') changeItems(() => { s.name = $('field-name').value; place(s); }, 'name');
});
$('field-options').addEventListener('input', () => {
  const s = state.selected;
  if (s?.kind === 'field') changeItems(() => { s.options = [...new Set($('field-options').value.split(',').map((o) => o.trim()).filter(Boolean))]; }, 'options');
});
$('field-needed').onchange = () => restyle({ needed: $('field-needed').checked });

// ---------- on the page ----------

const onPage = (page, e) => {
  const r = page.getBoundingClientRect(), k = scaleOf(page);
  return [(e.clientX - r.left) / k, (e.clientY - r.top) / k];
};
const blockAt = (blocks, [x, y]) => blocks.find((b) => b.lines.some((l) => x > l.x - 3 && x < l.x + l.w + 3 && y > l.base - l.size && y < l.base + l.size * 0.35) || (b.lines.length > 1 && x > b.x && x < b.x + b.w && y > b.lines[0].base - b.size && y < b.lines.at(-1).base));
const isHidden = (v, b) => v.hidden?.some((h) => b.lines.some((l) => Math.abs(h.x - l.x) < l.size && h.y < l.base && h.y + h.h > l.base - l.size * 0.5));

// A frame around the text a click would change.
function pointOut(at) {
  if (pdfEdit.over?.block === at?.block) return;
  pdfEdit.over?.el.remove();
  pdfEdit.over = null;
  if (!at) return;
  const { v, block: b } = at, el = Object.assign(document.createElement('div'), { className: 'pv-block' });
  const top = b.lines[0].base - b.size * 0.95, bottom = b.lines.at(-1).base + b.size * 0.3;
  Object.assign(el.style, { left: b.x - 3 + 'px', top: top + 'px', width: b.w + 6 + 'px', height: bottom - top + 'px' });
  v.el.append(el);
  pdfEdit.over = { block: b, el };
}

const textTool = () => pdfEdit.on && pdfEdit.tool === 'text' && showing() === 'file';
const pageUnder = (e) => { const page = e.target.closest?.('.pv-pdf-page'); return page && !page.closest('.pv-other') && !e.target.closest('.stamp, .pv-form [data-element-id], .pv-form section') ? page : null; };

let hoverAt = 0;
docEl.addEventListener('pointermove', async (e) => {
  if (!textTool() || e.buttons) return;
  const page = pageUnder(e), mine = ++hoverAt;
  if (!page) return pointOut(null);
  const blocks = await blocksOn(page.pdfView);
  if (mine !== hoverAt || !textTool()) return;
  const block = blockAt(blocks, onPage(page, e));
  pointOut(block && !isHidden(page.pdfView, block) ? { v: page.pdfView, block } : null);
});

let press = { x: 0, y: 0 };  // where the press before a click was, and the item selected then
viewer.addEventListener('pointerdown', (e) => { press = { x: e.clientX, y: e.clientY, item: state.selected }; }, true);
const writeAt = (page, [x, y]) => {
  const style = newText(), px = sizeOf(style);
  typeNew(addStamp(style, page, { x: Math.round(x) - TEXT_PAD.x, y: Math.round(y - px * 0.75) }));
};
docEl.addEventListener('click', async (e) => {
  // On a selected box, to write on top of it. The first click selects it, and a drag moves it.
  const box = textTool() && e.button === 0 && state.selected;
  if (box?.kind === 'box' && press.item === box && box.el.contains(e.target) && !e.target.closest('button, .resize') && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 4) return writeAt(box.page, onPage(box.page, e));
  const page = textTool() && e.button === 0 && pageUnder(e);
  if (!page) return;
  e.preventDefault();
  const v = page.pdfView, at = onPage(page, e), { view } = state, had = Boolean(press.item);
  const block = blockAt(await blocksOn(v), at);
  if (state.view !== view || !textTool()) return;
  if (block && !isHidden(v, block)) {
    const item = await busy(itemFor(v, block));
    if (state.view !== view || !textTool() || isHidden(v, block)) return;
    pointOut(null);
    const s = addStamp(item, page, { x: item.x, y: item.y });
    s.first = looksOf(s);
    typeNew(s, [e.clientX, e.clientY]);
  } else if (!had) {
    writeAt(page, at);
  }
});

// Drawing: a press, a drag, and a let go.
viewer.addEventListener('pointerdown', (e) => {
  if (!pdfEdit.on || !DRAGGED.includes(pdfEdit.tool) || e.button !== 0 || showing() !== 'file' || e.target.closest('.stamp')) return;
  const page = e.target.closest('.pv-pdf-page');
  if (!page) return;
  e.preventDefault();
  e.stopPropagation();
  select(null);
  const { tool, style } = pdfEdit, from = onPage(page, e), points = [from];
  const inPage = (ev) => { const [x, y] = onPage(page, ev); return [Math.max(0, Math.min(page.offsetWidth, x)), Math.max(0, Math.min(page.offsetHeight, y))]; };
  let item = null;
  const make = (to) => {
    const area = { x: Math.min(from[0], to[0]), y: Math.min(from[1], to[1]), w: Math.max(1, Math.abs(to[0] - from[0])), h: Math.max(1, Math.abs(to[1] - from[1])) };
    if (tool === 'pen') return penItem(points, style);
    if (tool === 'line' || tool === 'arrow') return { kind: 'line', arrow: tool === 'arrow', line: style.line, lineWidth: style.lineWidth, ...lineBetween(from, to) };
    if (tool === 'cover') return { kind: 'box', shape: 'cover', fill: style.cover, lineWidth: 0, ...area };
    if (tool === 'link') return { kind: 'link', url: '', toPage: 0, ...area };
    if (tool === 'field') return { kind: 'field', field: 'text', name: nextField(), options: [], needed: false, ...area };
    return { kind: 'box', shape: tool, line: style.line, lineWidth: style.lineWidth, outline: style.outline, fill: style.fill, ...area };
  };
  const show = (to) => {
    const data = make(to);
    if (!item) item = addStamp(data, page, { x: data.x, y: data.y });
    else { Object.assign(item, data); place(item); }
  };
  viewer.setPointerCapture(e.pointerId);
  const move = (ev) => {
    const to = inPage(ev);
    if (tool === 'pen') for (const c of ev.getCoalescedEvents?.() || []) points.push(inPage(c));
    if (tool === 'pen') points.push(to);
    if (item || Math.hypot(to[0] - from[0], to[1] - from[1]) > 3) show(to);
  };
  const up = () => {
    viewer.removeEventListener('pointermove', move);
    viewer.removeEventListener('pointerup', up);
    viewer.removeEventListener('pointercancel', up);
    if (tool === 'pen') return select(null);  // more strokes can follow
    if (!item) return;
    pickTool('text');
    select(item);
    if (tool === 'link') $('link-to').focus();
    if (tool === 'field') { $('field-name').focus(); $('field-name').select(); }
  };
  viewer.addEventListener('pointermove', move);
  viewer.addEventListener('pointerup', up);
  viewer.addEventListener('pointercancel', up);
}, true);

function penItem(points, style) {
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]), x = Math.min(...xs), y = Math.min(...ys);
  const stroke = points.map(([px, py]) => [px - x, py - y]);
  return { kind: 'pen', line: style.line, lineWidth: style.lineWidth, x, y, w: Math.max(1, Math.max(...xs) - x), h: Math.max(1, Math.max(...ys) - y), strokes: [stroke] };
}
function nextField() {
  const names = new Set(state.stamps.filter((s) => s.kind === 'field').map((s) => s.name));
  for (let n = 1; ; n++) if (!names.has(`Field ${n}`)) return `Field ${n}`;
}

// With a marker picked, selected text is marked as soon as the button is let go.
document.addEventListener('pointerup', () => {
  if (pdfEdit.on && MARKS.includes(pdfEdit.tool)) setTimeout(() => { if (addMark(pdfEdit.tool)) select(null); });
});

// ---------- pictures ----------

$('pdf-image').onclick = () => $('pdf-image-file').click();
$('pdf-image-file').onchange = async () => {
  const [file] = $('pdf-image-file').files;
  $('pdf-image-file').value = '';
  if (!file) return;
  try {
    await addPicture(file);
  } catch {
    toast(`Could not read "${file.name}".`, 4000);
  }
};
// Drawn anew, as a photo can be stored on its side. A photo stays a JPEG, which is far smaller.
async function addPicture(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url), page = visiblePage();
    const c = document.createElement('canvas'), k = Math.min(1, 3000 / Math.max(img.naturalWidth, img.naturalHeight));
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const fit = Math.min(1, (page.offsetWidth * 0.5) / c.width, (page.offsetHeight * 0.5) / c.height);
    pickTool('text');
    addStamp({ kind: 'image', png: file.type === 'image/jpeg' ? c.toDataURL('image/jpeg', 0.92) : c.toDataURL('image/png'), w: Math.round(c.width * fit), h: Math.round(c.height * fit) }, page);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ---------- find and replace ----------

function showReplace(on) {
  $('replace-row').hidden = !on;
  $('pdf-replace').setAttribute('aria-pressed', on);
  showItemBar();
  if (on) {
    select(null);
    $('replace-find').focus();
  }
}

// Replaces a word everywhere: in the PDF's text a line at a time, so that the others stay as they are, and in what was added.
async function replaceAll() {
  const find = $('replace-find').value, by = $('replace-by').value, { view } = state;
  if (!find) return $('replace-find').focus();
  const whole = $('replace-word').checked, words = find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(whole ? `(?<![\\p{L}\\p{M}\\p{N}_])${words}(?![\\p{L}\\p{M}\\p{N}_])` : words, $('replace-case').checked ? 'gu' : 'giu');
  select(null);
  let count = 0;
  // 'Colour' becomes 'Color' for 'colour' and 'color', unless the case has to match.
  const cased = (was) => ($('replace-case').checked || by !== by.toLowerCase() || was === was.toLowerCase() ? by
    : was.length > 1 && was === was.toUpperCase() ? by.toUpperCase() : was[0] !== was[0].toLowerCase() ? by.slice(0, 1).toUpperCase() + by.slice(1) : by);
  const swap = (text) => text.replace(re, (was) => { count++; return cased(was); });
  const made = [];
  await busy((async () => {
    for (const page of pages()) {
      const v = page.pdfView;
      if (!v || !(await v.page.getTextContent()).items.some((i) => i.str)) continue;
      for (const b of await blocksOn(v)) {
        const lines = b.lines.filter((l) => l.text.match(re));
        // One that goes on in the next line is only found in the paragraph as a whole.
        const across = b.lines.length > 1 && (b.text.match(re)?.length || 0) > lines.reduce((n, l) => n + l.text.match(re).length, 0);
        for (const part of across ? [b] : lines.map((l) => ({ ...b, x: l.x, w: l.w, size: l.size, text: l.text.trim(), lines: [l] }))) {
          if (isHidden(v, part)) continue;
          const item = await itemFor(v, part);
          if (state.view !== view) return;
          made.push([{ ...item, text: swap(item.text) }, page]);
        }
      }
    }
  })());
  if (state.view !== view || !pdfEdit.on) return;
  const added = state.stamps.filter((s) => s.kind === 'text' && s.text.match(re));
  if (!made.length && !added.length) return toast(`"${find}" isn't in this PDF.`);
  changeItems(() => {
    for (const s of added) {
      s.text = swap(s.text);
      s.textEl.textContent = s.text;
      dressText(s);
    }
    for (const [item, page] of made) item.text.trim() ? addStamp(item, page, { x: item.x, y: item.y }) : addStamp({ kind: 'gone', replaces: item.replaces }, page, { x: 0, y: 0 });
    select(null);
  });
  itemsChanged();
  viewer.focus();  // so that Ctrl+Z undoes this, not the typing
  toast(count === 1 ? 'Replaced 1 place.' : `Replaced ${count} places.`);
}
$('pdf-replace').onclick = () => showReplace($('replace-row').hidden);
$('replace-row').addEventListener('submit', (e) => { e.preventDefault(); replaceAll().catch((err) => { console.error(err); toast('Replacing failed: ' + err.message, 5000); }); });

// ---------- buttons and keys ----------

for (const b of document.querySelectorAll('[data-tool]')) b.onclick = () => { closeMenu(); pickTool(b.dataset.tool); };
for (const b of $('pdf-tools').querySelectorAll('[data-menu]')) b.onclick = () => toggleMenu($(b.dataset.menu), b);
$('pdf-date').onclick = () => { pickTool('text'); addDate(); };
$('pdf-note').onclick = () => { pickTool('text'); addNote(); };
$('pdf-done').onclick = () => {
  endPdfEdit();
  if (notSaved()) toast('Not saved yet. Save makes a copy with your changes.', 5000);
};
// A locked one gets its signature for Export PDF, which startPdfEdit sees to.
$('btn-sign-pdf').onclick = async () => {
  const { view } = state;
  await startPdfEdit();
  if (state.view === view && (pdfEdit.on || marking())) openSignature();
};
$('pdf-sign').onclick = () => { pickTool('text'); openSignature(); };
$('pdf-redo').onclick = () => redoChange(null) || toast('Nothing to redo.');
$('pdf-undo').onclick = () => undoItems(null) || undoField(null) || toast('Nothing to undo.');

// Returns true when it used the key.
function onPdfEditKey(e, mod, k) {
  if (!pdfEdit.on || showing() !== 'file') return false;
  const s = state.selected, typing = s?.textEl?.isContentEditable;
  if (mod && !e.altKey && (k === 'b' || k === 'i') && s?.kind === 'text') (k === 'b' ? $('text-bold') : $('text-italic')).click();
  else if (mod && !e.altKey && k === 'h') showReplace(true);
  else if (e.key === 'Escape' && !s) $('replace-row').hidden ? (pdfEdit.tool === 'text' ? endPdfEdit() : pickTool('text')) : showReplace(false);
  else if (e.key.startsWith('Arrow') && s && !typing && !mod && !MARKS.includes(s.kind) && !document.activeElement?.matches('input, select, textarea')) {
    const by = e.shiftKey ? 10 : 1, [dx, dy] = { ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, -by], ArrowDown: [0, by] }[e.key];
    changeItems(() => { s.x += dx; s.y += dy; place(s); }, 'nudge');
  } else return false;
  e.preventDefault();
  return true;
}
