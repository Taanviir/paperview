// The small Paperview on the page. Everything in it is made here: it opens no real files.
const $ = (id) => document.getElementById(id);
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const safe = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// ---------- icons, as in the app ----------

const page = (color, mark) => `<svg class="file" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path fill="${color}" d="M6 1.5h8.5L20.5 7.5V20a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 20V4A2.5 2.5 0 0 1 6 1.5z"/><path fill="#fff" fill-opacity=".45" d="M14.5 1.5v4a2 2 0 0 0 2 2h4z"/><g stroke="#fff" stroke-width="1.9">${mark}</g></svg>`;
const ICON = {
  pdf: page('#d93a32', '<path d="M7.5 18.5c3-1.5 4.5-5 4.5-8.5 0 4 2 6 4.8 6.2-3-.4-6.3.3-9.3 2.3z"/>'),
  word: page('#2f6fd6', '<path d="m7.5 11.5 2 7 2.5-6 2.5 6 2-7"/>'),
  slides: page('#d9622b', '<path d="M9 19v-7.5h3.5a2.4 2.4 0 0 1 0 4.8H9"/>'),
  sheet: page('#23935a', '<path d="M7.5 11.5h9v7h-9zM7.5 15h9M12 11.5v7"/>'),
  image: page('#8f58d1', '<path d="m7 18.5 3.3-4.5 2.4 3 1.5-1.8 2.8 3.3z" fill="#fff"/><circle cx="9" cy="10" r=".7" fill="#fff"/>'),
  media: page('#c93f8c', '<path d="M9.8 11.2v6.6l5.2-3.3z" fill="#fff"/>'),
  notes: page('#6f7b8c', '<path d="M7.5 11.5h9M7.5 15h9M7.5 18.5h5"/>'),
  code: page('#1b8ea6', '<path d="m9.5 11.5-3 3.3 3 3.3M14.5 11.5l3 3.3-3 3.3"/>'),
  mail: page('#3f6fae', '<path d="M7 11.5h10v7H7z"/><path d="m7 12 5 3.8 5-3.8"/>'),
  zip: page('#a67a2d', '<path d="M10.5 5h.01M12.5 7.5h.01M10.5 10h.01M12.5 12.5h.01"/><path d="M10 15.5h3v3.5h-3z"/>'),
};
const line = (d) => `<svg class="line" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const LINE = {
  search: line('<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>'),
  sign: line('<path d="M3 16c3 0 5-10 7.500-10S9 17 11.500 17s2.500-4 4.500-4 1.500 3 5 3"/><path d="M3 20.500h18"/>'),
  edit: line('<path d="M4 20l1-4L16.500 4.500l3 3L8 19z"/>'),
  compare: line('<rect x="3.500" y="4.500" width="17" height="15" rx="2"/><path d="M12 4.500v15"/>'),
  sun: line('<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M18.400 5.600 17 7M7 17l-1.400 1.400"/>'),
  moon: line('<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/>'),
  play: '<svg class="line" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 4.500v15l12-7.500z"/></svg>',
  pause: '<svg class="line" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6.500 4.500h4v15h-4zM13.500 4.500h4v15h-4z"/></svg>',
};

// ---------- the photo and the video ----------

// The lake, as it is `t` seconds into the video.
const lake = (g, w, h, t) => {
  const fill = (c) => (g.fillStyle = c);
  const sky = g.createLinearGradient(0, 0, 0, h * 0.62); sky.addColorStop(0, '#5f8fc4'); sky.addColorStop(0.6, '#f3b98a'); sky.addColorStop(1, '#fbe0b0');
  fill(sky); g.fillRect(0, 0, w, h);
  fill('#fff3d0'); g.beginPath(); g.arc(w * 0.68, h * 0.42, h * 0.07, 0, 7); g.fill();
  const hills = (base, high, c, seed) => { fill(c); g.beginPath(); g.moveTo(0, h * 0.62); for (let x = 0; x <= w; x += w / 160) { const u = x / w * 6 + seed; g.lineTo(x, h * base - h * high * (0.5 + 0.3 * Math.sin(u) + 0.2 * Math.sin(u * 2.3 + seed) + 0.06 * Math.sin(u * 7))); } g.lineTo(w, h * 0.62); g.fill(); };
  hills(0.56, 0.3, '#8c93b8', 1); hills(0.59, 0.2, '#5f6f98', 3.4); hills(0.62, 0.11, '#3d5170', 5.2);
  const water = g.createLinearGradient(0, h * 0.62, 0, h); water.addColorStop(0, '#f0c59a'); water.addColorStop(0.35, '#7d9dbb'); water.addColorStop(1, '#2f5679');
  fill(water); g.fillRect(0, h * 0.62, w, h * 0.38);
  for (let i = 0; i < 46; i++) { const y = h * (0.63 + 0.36 * (i / 46) ** 1.3), len = w * (0.03 + 0.05 * ((i * 37) % 10) / 10), x = ((i * 0.6180339 % 1) * w + t * w * 0.012 * (1 + i / 20)) % (w + len) - len; fill('rgb(255 240 214 / ' + (0.1 + 0.22 * ((i * 13) % 7) / 7) + ')'); g.fillRect(x, y, len, h * 0.003 * (1 + i / 20)); }
  for (let i = 0; i < 9; i++) { fill('rgb(255 236 190 / 0.35)'); const n = w * (0.05 - i * 0.003); g.fillRect(w * 0.68 - n / 2 + Math.sin(t * 2 + i) * w * 0.004, h * (0.635 + i * 0.022), n, h * 0.006); }
  const bx = w * (0.22 + 0.03 * t), by = h * 0.78 + Math.sin(t * 1.6) * h * 0.004, s = h * 0.13;
  g.save(); g.translate(bx, by); g.rotate(Math.sin(t * 1.3) * 0.02);
  fill('#fdf6e8'); g.beginPath(); g.moveTo(0, -s * 1.35); g.quadraticCurveTo(s * 0.85, -s * 0.7, s * 0.8, -s * 0.12); g.lineTo(0, -s * 0.12); g.fill();
  fill('#e2573f'); g.beginPath(); g.moveTo(-s * 0.08, -s * 1.1); g.quadraticCurveTo(-s * 0.6, -s * 0.6, -s * 0.62, -s * 0.12); g.lineTo(-s * 0.08, -s * 0.12); g.fill();
  fill('#7a4a2a'); g.beginPath(); g.moveTo(-s, 0); g.lineTo(s, 0); g.quadraticCurveTo(s * 0.75, s * 0.32, s * 0.45, s * 0.32); g.lineTo(-s * 0.6, s * 0.32); g.quadraticCurveTo(-s * 0.9, s * 0.3, -s, 0); g.fill(); g.restore();
  fill('#1f3247'); for (let i = 0; i < 13; i++) { const x = w * (0.83 + i * 0.016), y = h * (1.0 - i * 0.012), k = h * (0.2 + 0.1 * ((i * 7) % 5) / 5); for (let j = 0; j < 4; j++) { g.beginPath(); g.moveTo(x, y - k + j * k * 0.2); g.lineTo(x + k * (0.1 + j * 0.05), y - k * 0.55 + j * k * 0.2); g.lineTo(x - k * (0.1 + j * 0.05), y - k * 0.55 + j * k * 0.2); g.fill(); } g.fillRect(x - k * 0.02, y - k * 0.3, k * 0.04, k * 0.5); }
};

function draw(canvas, t) {
  const r = canvas.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2);
  const w = Math.round(r.width * k), h = Math.round(r.height * k);
  if (!w || !h) return;
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  lake(canvas.getContext('2d'), w, h, t);
}

// ---------- what's in the folder ----------

const PLAN = [
  ['h1', 'A weekend at the lake'], ['by', 'Mia, Sam and Leo, 12 to 14 June'],
  ['h2', 'Friday'], ['p', 'Train at 16:10 from platform 4. We get to the village at 18:35, and the cabin is a ten minute walk along the water.'], ['p', '[Dinner at the cabin. Sam cooks.|Dinner in the village.]'],
  ['h2', 'Saturday'], ['p', 'Boat from the jetty at [10:00|9:00]. Bring sun cream, because there is no shade out there.'], ['p', 'In the afternoon: the waterfall if it is dry, board games if it is not.'],
  ['h2', 'Sunday'], ['p', '[Slow breakfast. ]Swim before we pack, whatever the weather.'], ['p', 'Train home at [15:20|14:05]. Leave the key in the blue box by the door.'],
];
const now = (t) => t.replace(/\[([^|\]]*)(?:\|([^\]]*))?\]/g, '$1');
const changed = (t) => safe(t).replace(/\[([^|\]]*)(?:\|([^\]]*))?\]/g, (_, add, cut) => `${cut ? `<del>${cut}</del> ` : ''}<ins>${add}</ins>`);

const HIRE = [['h1', 'Boat hire'], ['by', 'Lakeside Boats, Saturday 13 June'], ['p', 'One sailing boat for three people, from 10:00 to 18:00. The price is 90.00, paid when you come back.'], ['p', 'I will bring the boat back by 18:00, dry and in one piece.']];
const BUDGET = [['Train, there and back', 'Mia', 108, 36], ['Cabin, two nights', 'Sam', 240, 80], ['Boat for the day', 'Leo', 90, 30], ['Food', 'Mia', 75, 25], ['Ice cream', 'Everyone', 27, 9]];
const IDEAS = [['Ideas for Saturday', 'Vote before Friday'], ['If it is sunny', 'The boat, the waterfall, then the boat again'], ['If it rains', 'Board games, and Leo makes pancakes']];
let list = `# Packing list

## Clothes

- [x] Rain jacket
- [x] Warm jumper
- [ ] Swimming things

## For the boat

- [x] Sun cream
- [ ] Snacks: apples, cheese, **a lot of chocolate**
- [ ] Speaker

> The cabin has towels and blankets.`;

const words = (parts) => parts.map(([, t]) => now(t));
const FILES = [
  { name: 'Boat hire.docx', kind: 'word', show: showHire, tools: ['sign'], words: () => words(HIRE) },
  { name: 'Budget.xlsx', kind: 'sheet', show: showBudget, words: () => BUDGET.map((r) => r.join('  ')) },
  { name: 'Ideas for Saturday.pptx', kind: 'slides', show: showIdeas, words: () => IDEAS.map((s) => s.join('. ')) },
  { name: 'On the boat.mp4', kind: 'media', show: showVideo, words: () => [] },
  { name: 'Packing list.md', kind: 'notes', show: showList, tools: ['edit'], words: () => list.split('\n').map((l) => l.replace(/^[#>\-\s]*(\[.\] )?|\*\*/g, '')).filter(Boolean) },
  { name: 'Plan.docx', kind: 'word', show: showPlan, tools: ['compare'], words: () => words(PLAN) },
  { name: 'The lake.png', kind: 'image', show: showPhoto, words: () => [] },
  { name: 'Train tickets.pdf', kind: 'pdf', show: showTickets, words: () => ['Train ticket, Friday 12 June. City Central 16:10, Lakeside 18:35', 'Train ticket, Sunday 14 June. Lakeside 15:20, City Central 17:45'] },
];

// ---------- the window ----------

const win = $('window');
win.append(el(`<div class="app">
  <div class="bar"><span class="folder">Weekend trip</span><button type="button" class="panel" aria-haspopup="dialog">${LINE.search}<span></span></button><button type="button" class="icon lights"></button></div>
  <div class="side" role="tablist" aria-label="Files in the folder" aria-orientation="vertical"></div>
  <div class="tools" role="toolbar" aria-label="What you can do with the file"></div>
  <div class="view" id="view" role="tabpanel" tabindex="0"></div>
  <div class="find" hidden><div class="box" role="dialog" aria-label="Find a file, or words in files"><label>${LINE.search}<input type="text" autocomplete="off" spellcheck="false" placeholder="A file, or words in one" role="combobox" aria-expanded="true" aria-controls="found" aria-label="Find a file, or words in files"></label><ul id="found" role="listbox"></ul></div></div>
</div>`));
const app = win.querySelector('.app'), side = app.querySelector('.side'), tools = app.querySelector('.tools'), view = $('view'), find = app.querySelector('.find'), box = find.querySelector('input'), found = $('found');
let open = null, leave = null, signature = null;

FILES.forEach((f, i) => {
  f.tab = el(`<button type="button" role="tab" id="f${i}" aria-controls="view" aria-selected="false" tabindex="-1">${ICON[f.kind]}<span>${f.name}</span></button>`);
  f.tab.onclick = () => show(f);
  side.append(f.tab);
});
side.onkeydown = (e) => {
  const to = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key], i = FILES.indexOf(open);
  const next = to ? FILES[(i + to + FILES.length) % FILES.length] : e.key === 'Home' ? FILES[0] : e.key === 'End' ? FILES.at(-1) : null;
  if (next) { e.preventDefault(); show(next); next.tab.focus(); }
};

function show(f, how = {}) {
  leave?.(); leave = null;
  open = f;
  for (const g of FILES) { g.tab.setAttribute('aria-selected', g === f); g.tab.tabIndex = g === f ? 0 : -1; }
  side.scrollTo({ left: f.tab.offsetLeft - side.clientWidth / 2 + f.tab.offsetWidth / 2 });
  app.querySelector('.panel span').textContent = f.name;
  view.setAttribute('aria-labelledby', f.tab.id);
  view.className = 'view ' + f.kind;
  view.replaceChildren();
  tools.replaceChildren();
  f.show(how);
  app.classList.toggle('bare', f.kind === 'media');
  if (f.kind !== 'media') zooms();
  view.scrollTo(0, 0);
  if (how.mark) mark(how.mark);
}
function tool(icon, text, act, on = false) {
  const b = el(`<button type="button" aria-pressed="${on}">${LINE[icon]}<span>${text}</span></button>`);
  b.onclick = () => act(b);
  tools.append(b);
  return b;
}
// Zooming, in the steps of the app.
let zoom = 1;
function zooms() {
  const z = el('<div class="zoom"><button type="button" aria-label="Zoom out">−</button><span role="status"></span><button type="button" aria-label="Zoom in">+</button></div>');
  const to = (n) => { zoom = Math.min(2, Math.max(0.5, Math.round(n * 10) / 10)); view.style.setProperty('--zoom', zoom); z.querySelector('span').textContent = Math.round(zoom * 100) + '%'; };
  const [less, more] = z.querySelectorAll('button');
  less.onclick = () => to(zoom - 0.1);
  more.onclick = () => to(zoom + 0.1);
  to(1);
  tools.append(z);
}
const paper = (parts, say = (t) => safe(now(t))) => el(`<article class="paper">${parts.map(([k, t]) => (k === 'by' ? `<p class="by">${say(t)}</p>` : `<${k}>${say(t)}</${k}>`)).join('')}</article>`);

// Marks the words that were looked for, and brings the first into view.
function mark(what) {
  const walk = document.createTreeWalker(view, NodeFilter.SHOW_TEXT), hits = [];
  while (walk.nextNode()) hits.push(walk.currentNode);
  for (const n of hits) {
    if (n.parentElement.closest('textarea, button')) continue;
    const parts = n.data.split(new RegExp(`(${what.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'));
    if (parts.length > 1) n.replaceWith(...parts.map((p, i) => (i % 2 ? Object.assign(document.createElement('mark'), { textContent: p }) : p)));
  }
  const first = view.querySelector('mark');
  if (first) view.scrollTop = first.getBoundingClientRect().top - view.getBoundingClientRect().top - view.clientHeight / 3;
}

// ---------- each kind of file ----------

function showPlan({ compare = false }) {
  const b = tool('compare', 'Compare', () => fill(b.getAttribute('aria-pressed') !== 'true'));
  const fill = (on) => {
    b.setAttribute('aria-pressed', on);
    view.replaceChildren(...(on ? [el('<p class="says">Compared with last week’s version</p>')] : []), paper(PLAN, on ? changed : undefined));
  };
  fill(compare);
}

function showHire({ sign = false }) {
  tool('sign', 'Sign', () => pad());
  const sheet = paper(HIRE);
  sheet.append(el('<div class="signed"><i></i>Name and date</div>'));
  view.replaceChildren(sheet);
  if (signature) put(sheet, signature);
  if (sign) pad();
}
// The signature on the page can be moved, as in the app.
function put(sheet, s) {
  sheet.querySelector('.ink')?.remove();
  const i = Object.assign(new Image(), { src: s.src, alt: 'Your signature', className: 'ink', draggable: false });
  i.style.translate = `${s.x}px ${s.y}px`;
  i.onpointerdown = (e) => {
    e.preventDefault(); i.setPointerCapture(e.pointerId);
    const from = { x: e.clientX - s.x, y: e.clientY - s.y };
    i.onpointermove = (m) => { s.x = m.clientX - from.x; s.y = m.clientY - from.y; i.style.translate = `${s.x}px ${s.y}px`; };
    i.onpointerup = i.onpointercancel = () => (i.onpointermove = null);
  };
  sheet.querySelector('.signed').prepend(i);
}
function pad() {
  app.querySelector('.pad')?.remove();
  const p = el('<div class="pad" role="dialog" aria-label="Draw your signature"><b>Draw your signature</b><canvas></canvas><div><button type="button" class="clear">Clear</button><span></span><button type="button" class="cancel">Cancel</button><button type="button" class="main add" disabled>Add signature</button></div></div>');
  app.append(p);
  const c = p.querySelector('canvas'), g = c.getContext('2d'), r = c.getBoundingClientRect(), k = Math.max(devicePixelRatio || 1, 2), add = p.querySelector('.add');
  let last = null, box = null;
  c.width = r.width * k; c.height = r.height * k; g.scale(k, k);
  Object.assign(g, { lineWidth: 2.6, lineCap: 'round', lineJoin: 'round', strokeStyle: '#24418f', fillStyle: '#24418f' });
  const at = (e) => { const b = c.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; box = box ? [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)] : [x, y, x, y]; return { x, y }; };
  c.onpointerdown = (e) => { if (e.button) return; last = at(e); last.mid = last; c.setPointerCapture(e.pointerId); g.beginPath(); g.arc(last.x, last.y, 1.3, 0, 7); g.fill(); add.disabled = false; };
  c.onpointermove = (e) => {
    if (!last) return;
    const all = e.getCoalescedEvents?.() ?? [];
    for (const m of all.length ? all : [e]) { const n = at(m), mid = { x: (last.x + n.x) / 2, y: (last.y + n.y) / 2 }; g.beginPath(); g.moveTo(last.mid.x, last.mid.y); g.quadraticCurveTo(last.x, last.y, mid.x, mid.y); g.stroke(); last = { ...n, mid }; }
  };
  c.onpointerup = c.onpointercancel = () => (last = null);
  const shut = () => { p.remove(); tools.querySelector('button')?.focus(); };
  p.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); shut(); } };
  p.querySelector('.cancel').onclick = shut;
  p.querySelector('.clear').onclick = () => { g.clearRect(0, 0, c.width, c.height); box = null; add.disabled = true; };
  add.onclick = () => {
    const [x, y, x2, y2] = [box[0] - 4, box[1] - 4, box[2] + 4, box[3] + 4], o = Object.assign(document.createElement('canvas'), { width: (x2 - x) * k, height: (y2 - y) * k });
    o.getContext('2d').drawImage(c, -x * k, -y * k);
    signature = { src: o.toDataURL(), x: 0, y: 0 };
    shut(); put(view.querySelector('.paper'), signature);
    view.querySelector('.signed').scrollIntoView({ block: 'nearest' });
  };
  p.querySelector('.cancel').focus({ preventScroll: true });
  leave = () => p.remove();
}

function showBudget({ mia = false }) {
  const rows = [['What', 'Who paid', 'Amount', 'Each'], ...BUDGET, ['Total', '', 540, 180]];
  const t = el(`<div class="grid"><table><thead><tr><td></td>${['A', 'B', 'C', 'D'].map((c) => `<th scope="col">${c}</th>`).join('')}</tr></thead><tbody>${rows.map((r, y) => `<tr><th scope="row">${y + 1}</th>${r.map((v, x) => `<td data-x="${x}" data-y="${y}"${typeof v === 'number' ? ' class="n"' : ''}>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
  const sum = el('<p class="sum" role="status"></p>');
  view.replaceChildren(t, sum);
  const cells = [...t.querySelectorAll('td[data-x]')];
  const pick = (test) => {
    const on = cells.filter((c) => { const yes = test(+c.dataset.x, +c.dataset.y); c.classList.toggle('on', yes); return yes; });
    const n = on.filter((c) => c.classList.contains('n')).map((c) => +c.textContent);
    const all = n.reduce((a, b) => a + b, 0);
    sum.textContent = n.length > 1 ? `Sum ${all}   Average ${+(all / n.length).toFixed(2)}   Count ${n.length}` : 'Drag over some numbers to add them up';
  };
  let from = null;
  const cell = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.grid td[data-x]');
  const to = (c) => { const [a, b] = [from, c].map((d) => [+d.dataset.x, +d.dataset.y]); pick((x, y) => x >= Math.min(a[0], b[0]) && x <= Math.max(a[0], b[0]) && y >= Math.min(a[1], b[1]) && y <= Math.max(a[1], b[1])); };
  t.onpointerdown = (e) => { const c = cell(e); if (!c || e.button) return; e.preventDefault(); if (e.ctrlKey && from) { c.classList.toggle('on'); pick((x, y) => cells.find((d) => +d.dataset.x === x && +d.dataset.y === y).classList.contains('on')); return; } from = c; t.setPointerCapture(e.pointerId); to(c); };
  t.onpointermove = (e) => { if (from && t.hasPointerCapture(e.pointerId)) { const c = cell(e); if (c) to(c); } };
  pick(mia ? (x, y) => x === 2 && rows[y][1] === 'Mia' : () => false);
}

function showIdeas() {
  view.replaceChildren(...IDEAS.map(([a, b], i) => el(`<article class="slide${i ? '' : ' first'}"><h1>${a}</h1><p>${b}</p></article>`)));
}

function showPhoto() {
  const c = el('<canvas class="photo" role="img" aria-label="A sailing boat on a lake at sunset"></canvas>');
  view.replaceChildren(c);
  const again = new ResizeObserver(() => draw(c, 6)); again.observe(c);
  leave = () => again.disconnect();
}

const LONG = 8;
function showVideo() {
  const v = el(`<div class="player"><canvas role="img" aria-label="A video of a boat on a lake"></canvas><div class="controls"><button type="button" aria-label="Play">${LINE.play}</button><time>0:00</time><input type="range" min="0" max="${LONG}" step="0.01" value="0" aria-label="Where in the video"><time>0:0${LONG}</time></div></div>`);
  view.replaceChildren(v);
  const c = v.querySelector('canvas'), b = v.querySelector('button'), bar = v.querySelector('input'), said = v.querySelector('time');
  let at = 0, was = 0, run = 0;
  const say = () => { draw(c, at * 2); bar.value = at; bar.style.setProperty('--part', (at / LONG) * 100 + '%'); said.textContent = '0:0' + Math.floor(at); };
  const stop = () => { cancelAnimationFrame(run); run = 0; b.innerHTML = LINE.play; b.setAttribute('aria-label', 'Play'); };
  const tick = (t) => { at += (t - was) / 1000; was = t; if (at >= LONG) { at = LONG; say(); return stop(); } say(); run = requestAnimationFrame(tick); };
  const play = () => { if (run) return stop(); if (at >= LONG) at = 0; was = performance.now(); b.innerHTML = LINE.pause; b.setAttribute('aria-label', 'Pause'); run = requestAnimationFrame(tick); };
  b.onclick = c.onclick = play;
  bar.oninput = () => { at = +bar.value; say(); };
  const again = new ResizeObserver(say); again.observe(c);
  leave = () => { stop(); again.disconnect(); };
}

// The little of Markdown the list uses.
const styled = (t) => safe(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>');
const markdown = (text) => text.split('\n').map((l, i) => {
  const m = /^(#{1,3}) (.*)/.exec(l) ?? [];
  if (m[1]) return `<h${m[1].length}>${styled(m[2])}</h${m[1].length}>`;
  const c = /^- \[( |x)\] (.*)/i.exec(l);
  if (c) return `<label><input type="checkbox" data-line="${i}"${c[1] === ' ' ? '' : ' checked'}><span>${styled(c[2])}</span></label>`;
  if (l.startsWith('- ')) return `<p class="dot">${styled(l.slice(2))}</p>`;
  if (l.startsWith('> ')) return `<blockquote>${styled(l.slice(2))}</blockquote>`;
  return l.trim() ? `<p>${styled(l)}</p>` : '';
}).join('');
function showList({ edit = false }) {
  const b = tool('edit', 'Edit', () => fill(b.getAttribute('aria-pressed') !== 'true', true));
  const sheet = el('<article class="paper md"></article>'), code = el('<textarea spellcheck="false" aria-label="The packing list as text"></textarea>');
  const say = () => (sheet.innerHTML = markdown(list));
  sheet.onchange = (e) => { const n = +e.target.dataset.line, all = list.split('\n'); all[n] = all[n].replace(/\[.\]/, e.target.checked ? '[x]' : '[ ]'); list = all.join('\n'); code.value = list; };
  code.oninput = () => { list = code.value; say(); };
  const fill = (on, focus) => {
    b.setAttribute('aria-pressed', on);
    view.classList.toggle('both', on);
    code.value = list; say();
    view.replaceChildren(...(on ? [code] : []), sheet);
    if (on && focus) { code.focus({ preventScroll: true }); code.setSelectionRange(list.length, list.length); }
  };
  fill(edit, edit);
}

function showTickets() {
  const bars = [...Array(34)].map((_, i) => `<i style="width:${1 + ((i * 7 + 3) % 4)}px;margin-right:${1 + ((i * 5) % 3)}px"></i>`).join('');
  view.replaceChildren(...[['Friday 12 June', 'City Central', '16:10', 'Lakeside', '18:35'], ['Sunday 14 June', 'Lakeside', '15:20', 'City Central', '17:45']].map(([day, a, at, b, on]) => el(`<article class="ticket"><header><b>Train ticket</b><span>${day}</span></header><div class="way"><div><b>${a}</b>${at}</div><div><b>${b}</b>${on}</div></div><div class="seats"><div>Travellers<b>3 adults</b></div><div>Coach<b>7</b></div><div>Seats<b>41, 42, 43</b></div><span class="bars" aria-hidden="true">${bars}</span></div></article>`)));
}

// ---------- finding ----------

let hits = [], at = 0;
function look() {
  const q = box.value.trim(), low = q.toLowerCase();
  hits = FILES.filter((f) => f.name.toLowerCase().includes(low)).map((f) => ({ f, html: `<b>${safe(f.name)}</b>` }));
  if (low.length > 1) for (const f of FILES) for (const w of f.words()) {
    const i = w.toLowerCase().indexOf(low);
    if (i >= 0) { const a = Math.max(0, i - 28); hits.push({ f, mark: q, html: `<span>${a ? '…' : ''}${safe(w.slice(a, i))}<mark>${safe(w.slice(i, i + q.length))}</mark>${safe(w.slice(i + q.length, i + 46))}</span><small>${safe(f.name)}</small>` }); }
  }
  at = 0;
  found.innerHTML = hits.map((h, i) => `<li role="option" id="h${i}">${ICON[h.f.kind]}${h.html}</li>`).join('') || '<li class="none">Nothing found</li>';
  point();
}
function point() {
  [...found.children].forEach((l, i) => l.setAttribute('aria-selected', i === at && hits.length > 0));
  if (hits.length) { box.setAttribute('aria-activedescendant', 'h' + at); const l = found.children[at]; if (l.offsetTop < found.scrollTop) found.scrollTop = l.offsetTop; else if (l.offsetTop + l.offsetHeight > found.scrollTop + found.clientHeight) found.scrollTop = l.offsetTop + l.offsetHeight - found.clientHeight; }
}
function search(text = '') { find.hidden = false; box.value = text; look(); box.focus({ preventScroll: true }); }
function stopSearch(back = true) { find.hidden = true; if (back) app.querySelector('.panel').focus({ preventScroll: true }); }
const take = (h) => { stopSearch(false); show(h.f, { mark: h.mark }); h.f.tab.focus({ preventScroll: true }); };
app.querySelector('.panel').onclick = () => search();
box.oninput = look;
box.onkeydown = (e) => {
  if (e.key === 'Escape') stopSearch();
  else if (e.key === 'Enter' && hits[at]) take(hits[at]);
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % (hits.length || 1); point(); }
};
found.onpointermove = (e) => { const l = e.target.closest('[role=option]'); if (l) { at = [...found.children].indexOf(l); point(); } };
found.onclick = (e) => { const l = e.target.closest('[role=option]'); if (l) take(hits[[...found.children].indexOf(l)]); };
find.onpointerdown = (e) => { if (e.target === find) { e.preventDefault(); stopSearch(); } };

// ---------- light and dark ----------

const system = matchMedia('(prefers-color-scheme: dark)');
let chosen = null;
function lights(dark) {
  app.classList.toggle('dark', dark);
  const b = app.querySelector('.lights');
  b.innerHTML = dark ? LINE.sun : LINE.moon;
  b.setAttribute('aria-label', dark ? 'Light' : 'Dark');
  document.querySelector('[data-try=dark]').textContent = dark ? 'Turn on the lights' : 'Turn off the lights';
}
system.addEventListener('change', () => { if (chosen === null) lights(system.matches); });
app.querySelector('.lights').onclick = () => lights((chosen = !app.classList.contains('dark')));

// ---------- what to try ----------

const file = (name) => FILES.find((f) => f.name.startsWith(name));
const TRY = {
  sign: () => show(file('Boat'), { sign: true }),
  sum: () => show(file('Budget'), { mia: true }),
  compare: () => show(file('Plan'), { compare: true }),
  find: () => search('boat'),
  edit: () => show(file('Packing'), { edit: true }),
  dark: () => lights((chosen = !app.classList.contains('dark'))),
};
$('tries').onclick = (e) => {
  const what = e.target.closest('button')?.dataset.try;
  if (!what) return;
  if (!find.hidden) stopSearch(false);
  TRY[what]();
  const r = win.getBoundingClientRect();
  if (r.top < 0 || r.bottom > innerHeight) win.scrollIntoView({ block: r.height < innerHeight ? 'center' : 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
};

for (const li of document.querySelectorAll('#kinds li')) li.insertAdjacentHTML('afterbegin', ICON[li.dataset.kind]);
lights(system.matches);
show(file('Train'));
