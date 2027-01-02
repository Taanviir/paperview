// The files on this page are made up here. It opens no real ones.
const $ = (id) => document.getElementById(id), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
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
const safe = (t) => (t.lastIndexOf('⟦') > t.lastIndexOf('⟧') ? t.slice(0, t.lastIndexOf('⟦')) : t).replace(/⟧(?=[^⟦]*⟧)/g, '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]).replace(/⟦/g, '<b>').replace(/⟧/g, '</b>');
let seed = 7; const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
const hex = (n) => Array.from({ length: n }, () => rnd(256).toString(16).padStart(2, '0')).join(' ') + ' ';
const fill = (t, n = 5200) => { while (t.length < n) t += t; return t.slice(0, n); };

// Phones and tablets get a page to scroll, with the files under each other.
const touch = matchMedia('(max-width: 900px), (pointer: coarse)'), phone = touch.matches;
touch.addEventListener('change', () => location.reload());
document.body.classList.toggle('phone', phone);

// ---------- what the computer sees ----------
const FILES = [
  ['Start', 'exe', '4d 5a 90 00 03 00 00 00 04 00 00 00 ff ff 00 00 b8 00 00 00 ⟦This program cannot be run in DOS mode.⟧ ' + hex(260) + '⟦P a p e r v i e w⟧ ' + hex(1500)],
  ['Train tickets.pdf', 'pdf', fill('%PDF-1.7 1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj 4 0 obj << /Length 1874 >> stream 0.12 0.31 0.47 rg 0 300 640 60 re f BT /F1 20 Tf 36 321 Td ⟦(Train ticket)⟧ Tj ET BT /F1 30 Tf 36 236 Td ⟦(City Central)⟧ Tj ET BT /F2 22 Tf 36 200 Td ⟦(16:10)⟧ Tj ET BT /F1 30 Tf 330 236 Td ⟦(Lakeside)⟧ Tj ET 0.85 0.86 0.88 RG [5 5] 0 d 36 168 m 604 168 l S 470 40 2 100 re f 475 40 4 100 re f 482 40 1 100 re f endstream endobj xref 0 9 0000000000 65535 f 0000000015 00000 n trailer << /Size 9 /Root 1 0 R >> startxref 2741 %%EOF ')],
  ['Boat hire.docx', 'docx', fill('PK\u0003\u0004 word/document.xml <w:p><w:pPr><w:spacing w:before="0" w:after="60"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Georgia"/><w:b/><w:color w:val="1F4E79"/><w:sz w:val="52"/></w:rPr><w:t xml:space="preserve">⟦Boat hire⟧</w:t></w:r></w:p><w:p><w:r><w:t>⟦One sailing boat for three people⟧</w:t></w:r></w:p><w:p><w:r><w:rPr><w:sz w:val="22"/></w:rPr><w:t>⟦I will bring it back dry and in one piece.⟧</w:t></w:r></w:p><w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1300" w:right="1440"/></w:sectPr> ')],
  ['Budget.xlsx', 'xlsx', fill('<sheetData><row r="2" spans="1:4"><c r="A2" s="3" t="s"><v>4</v></c><c r="B2" t="s"><v>5</v></c><c r="C2" s="2"><v>⟦108⟧</v></c><c r="D2"><f>C2/3</f><v>⟦36⟧</v></c></row><row r="3"><c r="A3" s="3" t="s"><v>6</v></c><c r="C3" s="2"><v>⟦240⟧</v></c><c r="D3"><f>C3/3</f><v>⟦80⟧</v></c></row></sheetData><si><t>⟦Cabin, two nights⟧</t></si><si><t>⟦Boat for the day⟧</t></si><cellXfs count="4"><xf numFmtId="0" fontId="1" fillId="2" applyFont="1"/></cellXfs> ')],
  ['Ideas for Saturday.pptx', 'pptx', fill('<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title 1"/></p:nvSpPr><p:spPr><a:xfrm><a:off x="914400" y="2130425"/><a:ext cx="10363200" cy="1470025"/></a:xfrm></p:spPr><p:txBody><a:bodyPr anchor="ctr"/><a:p><a:r><a:rPr lang="en-GB" sz="6000" b="1"><a:latin typeface="Georgia"/></a:rPr><a:t>⟦Ideas for Saturday⟧</a:t></a:r></a:p></p:txBody></p:sp><p:bg><a:solidFill><a:srgbClr val="F0B84F"/></a:solidFill></p:bg><a:t>⟦Vote before Friday⟧</a:t> ')],
  ['The lake.png', 'png', '89 50 4e 47 0d 0a 1a 0a 00 00 00 0d 49 48 44 52 00 00 07 80 00 00 05 00 08 06 00 00 00 ⟦IHDR 1920 x 1280⟧ 49 44 41 54 78 9c ' + hex(1900)],
  ['On the boat.mp4', 'mp4', '00 00 00 20 66 74 79 70 69 73 6f 6d 00 00 02 00 ⟦ftypisom iso2avc1⟧ 00 00 00 08 66 72 65 65 6d 64 61 74 ' + hex(1900)],
  ['Packing list.md', 'md', fill('# ⟦Packing list⟧\n\n- [x] ⟦Rain jacket⟧\n- [x] ⟦Warm jumper⟧\n- [ ] ⟦Swimming things⟧\n- [x] ⟦Sun cream⟧\n- [ ] ⟦Snacks⟧: apples, cheese, **⟦a lot of chocolate⟧**\n- [ ] ⟦Speaker⟧\n\n> The cabin has towels and blankets.\n\n', 4200)],
  ['Get it', 'end', "/// Reading a file and drawing the first of it, away from the window so that never waits. namespace paperview /// How much of a text shows. One whose name doesn't say it's text could be a disk image, and /// Markdown is laid out all at once. pub const OTHER_LIMIT: u64 = 2097152 priv const MARKDOWN_LIMIT: u64 = 5242880 priv const TEXT_LIMIT: u64 = 104857600 fn show_limit(path: str) -> u64 { let ext = ext_of(path) if ext == \"md\" || ext == \"markdown\" { MARKDOWN_LIMIT } else if kind_of(path) != .Other || holds_text(path) { TEXT_LIMIT } else { OTHER_LIMIT } } /// A picture with more pixels is only held whole while it's looked at closely. pub const ROOMY: u64 = 32000000 /// Pixels in a picture that's kept whole. priv const SMALL_PICTURE: f32 = 6000000.0 // Graphics cards take no picture larger. priv const MAX_ACROSS: f64 = 16384.0 pub const MAX_FILE: u64 = 1073741824 priv const MOST_MAIL: u64 = 268435456 /// A page drawn before the window asked, at the size it's expected to ask for. pub struct Drawn { pub page: u64, pub sharp: f32, pub bits: paint.Bitmap } /// A file that's been read, for `give` to hand over. pub struct Opened { pub path: str pub s: State pub desk: Desk /// The picture as it's to be shown, which may be smaller than it is, and its own size. pub picture: Option<image.Image> = .None pub full_w: u32 = 0 pub moving: Option<Moving> = .None pub full_h: u32 = 0 pub drawn: Vec<Drawn> = [] pub pack: Option<Pack> = .None pub letter: Option<Letter> = .None /// What it was laid out for, and the file as it was then. Only of one read ahead. pub fits: str = \"\" pub seen: str = \"\" } /// As much of the window's state as decides how a file is laid out and how large it shows. pub fn stand_in(s: State, path: str) -> State { let o = State { path: path.clone(), dark: s.dark, scale: s.scale, win_w: s.win_w, win_h: s.win_h, sidebar: s.sidebar, alone: s.alone, side_wide: s.side_wide, right: if s.right == .Details { .Details } else { .None }, web_code: s.web_code, as_code: true, wrap_code: s.wrap_code, diff: diff_for(s, path) } // The sidebar only counts when there's a folder in it, and opening a file brings one. o.tree.root = if s.tree.root == \"\" { dir_name(path) } else { s.tree.root.clone() } for p in s.spots { if p.path == path { o.spots.push(p.clone()) } } o } /// Everything about the window that a file is laid out by. pub fn fit_of(s: State) -> str { \"${s.win_w} ${s.win_h} ${s.scale} ${s.dark} ${s.sidebar} ${s.alone} ${s.side_wide} ${s.right == .Details} ${s.web_code} ${s.wrap_code} ${s.git.only} ${s.git.flip} ${s.git.rev}\" } /// Everything that can be done to a file without the window. Trouble ends up in `note`. pub fn open_file(move s: State, move desk: Desk, path: str, password: str) -> Opened needs { std.sys.Fs, std.tasks.Tasks, winshell.Pictures, winshell.Programs } { let o = Opened { path: path.clone(), s: move s, desk: move desk } if std.mem.take(mut o.s.diff) is .Some(d) { if read_changes(mut o, d, path) { back_to_spot(mut o.s); first_page(mut o); return o } if d.kind == .Deleted { o.s.note = \"${base_name(path)} was deleted, and what it held can't be shown.\"; return o } } match kind_of(path) { .Image => { if read_fitting(path, o.desk.places, o.s, 0) is .Some(f) { o.full_w = f.w o.full_h = f.h let head: Option<Vec<u8>> = if ext_of(path) == \"gif\" { .None } else { try photo_head(path) } if ext_of(path) == \"gif\" || head is .Some(h) && may_move(h) { let bytes: Option<std.bytes.Bytes> = try std.sys.Fs.read_regular_bounded(path, MAX_PICTURE_FILE) if move bytes is .Some(b) { o.moving = moving_of(b.into_vec()) } } o.picture = .Some(image.Image { w: f.img.w, h: f.img.h, pixels: std.mem.take(mut f.img.pixels) }) } else { o.s.refuse(path, \"no picture in it\", \"${base_name(path)} isn't a picture Paperview can read.\") } return o } .Media => return o .Archive => { try { o.pack = .Some(read_pack(path)?) } catch { std.sys.IoError { kind, .. } => o.s.refuse(path, \"$kind\", \"Couldn't read ${base_name(path)}.\") e => o.s.refuse(path, \"$e\", \"${base_name(path)} is damaged, or isn't a zip.\") } return o } .Mail => { let bytes: Option<std.bytes.Bytes> = try std.sys.Fs.read_regular_bounded(path, MOST_MAIL) let why = \"over $MOST_MAIL bytes\" if move bytes is .Some(b) { match try read_letter(path, b.into_vec()) { .Ok(l) => o.letter = .Some(move l), .Err(e) => why = \"$e\" } } if o.letter.is_none() { o.s.refuse(path, why, \"${base_name(path)} isn't an email Paperview can read.\") } return o } .Web if !o.s.web_code => return o .Other if is_packed(path) => { o.s.note = \"Paperview doesn't open ${ext_of(path)} files.\"; return o } .Text | .Web | .Other => { let most = show_limit(path) let bytes: Option<std.bytes.Bytes> = try std.sys.Fs.read_regular_bounded(path, most) if bytes.is_none() { bytes = try read_start(path, most); if bytes.is_some() { o.s.short = \"Only the first ${most / 1048576} MB of this file is shown.\" } } match bytes { .Some(b) => { if looks_binary(b.view_of()) { o.s.note = \"${base_name(path)} holds data, not text, so there's nothing to read here.\" } else { o.desk.open_text(mut o.s, b.view_of(), path) } } .None => o.s.refuse(path, \"no text\", \"Paperview can't show ${base_name(path)}.\") } } .Word | .Slides | .Sheet | .Pdf => { let bytes: Option<std.bytes.Bytes> = try std.sys.Fs.read_regular_bounded(path, MAX_FILE) match move bytes { .Some(b) => read_in(mut o.desk, mut o.s, b.into_vec(), path, password) .None => o.s.refuse(path, \"couldn't be read whole\", \"Couldn't read ${base_name(path)}.\") } } } back_to_spot(mut o.s) first_page(mut o) o } /// Reads a picture for the window. One much larger than it shows is made the size it shows: the /// graphics card would shrink it roughly, and 24 megapixels take 96 MB. pub fn read_fitting(path: str, places: Places, s: State, turn: u64) -> Option<Fitting> needs { std.tasks.Tasks, std.sys.Fs, winshell.Pictures } { let side = turn % 2 == 1 let .Some(f) = picture_at(path, places, { w, h => if side { share_shown(s, h, w) } else { share_shown(s, w, h) } }) else { return .None } if turn % 4 == 0 { return .Some(move f) } .Some(Fitting { img: turn_picture(f.img, turn), w: if side { f.h } else { f.w }, h: if side { f.w } else { f.h } }) } /// How much of its own size a picture is kept at. priv fn share_shown(s: State, w: u32, h: u32) -> f32 { let o = State { win_w: s.win_w, win_h: s.win_h, scale: s.scale, sidebar: s.sidebar, side_wide: s.side_wide, right: if s.right == .Details { .Details } else { .None }, path: s.path.clone(), what: .Picture } o.tree.root = s.tree.root.clone() o.spots = s.spots.clone() o.leaves.push(Leaf { w: w.to_f32(), h: h.to_f32() }) back_to_spot(mut o) let z = shown_zoom(o) * o.scale let roomy = w.to_u64() * h.to_u64() <= ROOMY if ext_of(s.path) == \"svg\" { return std.f32.min(z, most_share(s.path, w, h)) } if z < 0.7 || (!roomy && z < 1.0) { z } else { most_share(s.path, w, h) } } /// An SVG is drawn, so it can be larger than itself. pub fn most_share(path: str, w: u32, h: u32) -> f32 { let most = if ext_of(path) == \"svg\" { std.f64.min((ROOMY.to_f64() / (w.to_f64() * h.to_f64())).sqrt(), 64.0) } else { 1.0f64 } std.f64.min(MAX_ACROSS / std.num.max(w, h).to_f64(), most).to_f32() } /// How much of its size a picture is wanted at when it's shown `across` pixels wide: as much as shows, in steps so that /// zooming in doesn't read it each time. The graphics card has no trouble with a small one. pub fn share_wanted(path: str, l: Leaf, across: f32) -> f32 { let most = most_share(path, l.w.to_u32(), l.h.to_u32()) if ext_of(path) != \"svg\" && l.w * l.h <= SMALL_PICTURE { return most } for step in [0.125f32, 0.25, 0.5, 1.0, 2.0, 4.0, 8.0, 16.0, 32.0] { if step < most && across <= l.w * step * 1.04 { return step } } most } /// Draws the page that shows first, before the window asks. priv fn first_page(mut o: Opened) needs { std.sys.Fs, std.tasks.Tasks } { let (first, end) = in_view(o.s, 0.0) if first < end && first < o.s.doc.pages.len() { let sharp = sharp_for(o.s, first) if (o.s.what == .Slides) { o.desk.fine_as(mut o.s, (sharp * 4.0 / 3.0).to_f64()) } o.desk.ready(mut o.s, first) let bits: Option<paint.Bitmap> = try paint.render_page(o.s.doc.pages[first], o.s.doc, mut o.desk.faces, (sharp * 4.0 / 3.0).to_f64()) if bits is .Some(b) { o.drawn.push(Drawn { page: first, sharp: sharp, bits: b.clone() }) } } } /// The most a file may be to show line by line beside what it was. priv const MOST_DIFFED: u64 = 2097152 /// The file beside what it was. False when that can't be shown. priv fn read_changes(mut o: Opened, given: Diff, path: str) -> bool needs { std.sys.Fs, winshell.Programs } { let d = Diff { root: given.root.clone(), id: given.id.clone(), kind: given.kind, exe: given.exe.clone(), before: given.before.clone(), unfolded: given.unfolded.clone(), moved: given.moved, on: given.on } if d.before.is_none() { d.before = before_of(d.exe, d.root, d.id) } let now: Option<std.bytes.Bytes> = if d.kind == .Deleted { .Some(std.bytes.Bytes.new()) } else { try std.sys.Fs.read_regular_bounded(path, MOST_DIFFED) } let .Some(a) = d.before e"],
];
$('raws').innerHTML = FILES.map(([, big, t]) => `<div class="raw"><p>${safe(t)}</p><strong>${big}</strong></div>`).join('');
$('steps').innerHTML = '<div class="step"></div>'.repeat(FILES.length);
const raws = [...$('raws').children];
// Bytes never sit still.
const live = [...document.querySelectorAll('.raw p')].filter((_, i) => [0, 5, 6].includes(i)).map((p) => p.lastChild);
if (!still) setInterval(() => { if (document.hidden) return; for (const n of live) { if (n.parentElement.parentElement.style.visibility !== 'visible') continue; for (let k = 0; k < 14; k++) { const i = Math.floor(Math.random() * (n.length / 3)) * 3 + 1; n.replaceData(i, 2, Math.floor(Math.random() * 256).toString(16).padStart(2, '0')); } } }, 90);

// ---------- the window ----------
// The app's own drawings, from app/art.blood.
const ART = { search: "<circle cx='11' cy='11' r='7'/><path d='m20 20-4-4'/>", edit: "<path d='M4 20h4L19 9l-4-4L4 16z'/><path d='m13 7 4 4'/>", mark: "<path d='M3 17c3-1 5-9 7-9s-2 9 0 9 3-4 4.5-4-.5 3 1 3 3-1.5 5.5-1.5'/><path d='M3 21h18'/>", aloud: "<path d='M11 5 6.5 9H3v6h3.5l4.5 4z'/><path d='M15 9.5a4 4 0 0 1 0 5'/><path d='M18 7a8 8 0 0 1 0 10'/>", less: "<path d='M6 12h12'/>", more: "<path d='M6 12h12M12 6v12'/>", least: "<path d='M5 12h14'/>", most: "<rect x='5' y='5' width='14' height='14'/>", shut: "<path d='m5 5 14 14M19 5 5 19'/>" };
const art = (n) => `<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">${ART[n]}</svg>`;
// The app's file icons, in the order of KINDS.
const MARKS = [, ["#d93a32", "<path d='M7.5 18.5c3-1.5 4.5-5 4.5-8.5 0 4 2 6 4.8 6.2-3-.4-6.3.3-9.3 2.3z'/>"], ["#2f6fd6", "<path d='m7.5 11.5 2 7 2.5-6 2.5 6 2-7'/>"], ["#23935a", "<path d='M7.5 11.5h9v7h-9zM7.5 15h9M12 11.5v7'/>"], ["#d9622b", "<path d='M9 19v-7.5h3.5a2.4 2.4 0 0 1 0 4.8H9'/>"], ["#8f58d1", "<path d='m7 18.5 3.3-4.5 2.4 3 1.5-1.8 2.8 3.3z' fill='#fff'/><circle cx='9' cy='10' r='.7' fill='#fff'/>"], ["#c93f8c", "<path d='M9.8 11.2v6.6l5.2-3.3z' fill='#fff'/>"], ["#6f7b8c", "<path d='M7.5 11.5h9M7.5 15h9M7.5 18.5h5'/>"]];
const fileArt = (i) => `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><g stroke="none"><path fill="${MARKS[i][0]}" d="M6 1.5h8.5L20.5 7.5V20a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 20V4A2.5 2.5 0 0 1 6 1.5z"/><path fill="#fff" fill-opacity=".45" d="M14.5 1.5v4a2 2 0 0 0 2 2h4z"/></g><g stroke="#fff" stroke-width="1.9">${MARKS[i][1]}</g></svg>`;
const KINDS = [, ['PDF'], ['Word', 'document'], ['Excel', 'spreadsheet'], ['PowerPoint', 'slides'], ['Photo'], ['Video'], ['Notes']];
const title = (i) => `<b>${KINDS[i].join(' ')}</b><i>›</i><span>${FILES[i][0]}</span>`;
// Under each example on a phone.
const TELLS = ['', "Behind this page is what's inside the file. Paperview turns it into this.", 'Try it: sign with your finger', 'Try it: tap numbers to add them up', 'Try it: tap for the next slide', 'Photos from an iPhone open too', 'Try it: press Play', 'Try it: tick what you have packed', ''];
const glass = $('glass'), seen = $('seen');
let now = { w: 80, h: 80, x: 0, y: 0 }, held = null, at0 = -1;
let jump = null, landed = 0, more = 0;
const near = (i) => Math.min(FILES.length - 1, Math.max(0, i));
const aim = () => (jump ? jump.to : near(Math.round(scrollY / innerHeight)));
// Moves by itself instead of the browser's smooth scrolling, which starts over with every repeat of a held key.
function go(i, lasts = 420) {
  if (i === aim()) { more = 0; return; }
  if (still) landed = performance.now() + 200; else jump = { from: at0, to: i, since: performance.now(), lasts };
  scrollTo({ top: i * innerHeight, behavior: 'instant' });
}
const tabs = FILES.map(([name], i) => {
  if (!KINDS[i]) return null;
  const b = document.createElement('button');
  b.type = 'button'; b.title = name; b.innerHTML = `${fileArt(i)}<span>${KINDS[i][0]}</span>`;
  b.onclick = () => go(i);
  $('files').append(b);
  return b;
});
FILES.forEach((f, i) => {
  if (!KINDS[i]) return;
  const b = document.createElement('button');
  b.type = 'button'; b.innerHTML = `${fileArt(i)}<span>${KINDS[i][0]}</span>`;
  b.onclick = () => (phone ? document.querySelectorAll('.card')[i].scrollIntoView({ behavior: still ? 'auto' : 'smooth' }) : go(i));
  $('kinds').append(b);
});
$('bar').onpointerdown = (e) => { held = { x: e.clientX - now.x, y: e.clientY - now.y }; $('bar').setPointerCapture(e.pointerId); };
$('bar').onpointermove = (e) => { if (held) { now.x = e.clientX - held.x; now.y = e.clientY - held.y; } };
$('bar').onpointerup = $('bar').onpointercancel = () => (held = null);
const dots = FILES.map(([name], i) => {
  const b = document.createElement('button');
  b.type = 'button'; b.ariaLabel = KINDS[i] ? KINDS[i].join(' ') : i ? 'Download' : 'Start';
  b.onclick = () => go(i);
  $('dots').append(b);
  return b;
});
const KEYS = { ArrowDown: 1, ArrowRight: 1, PageDown: 1, ArrowUp: -1, ArrowLeft: -1, PageUp: -1, Home: -99, End: 99 };
addEventListener('keydown', (e) => {
  if (phone || e.target.isContentEditable || document.querySelector('dialog[open]')) return;
  let by = KEYS[e.key];
  if (e.key === ' ' && !e.target.closest('button, a, input, [role=button]')) by = e.shiftKey ? -1 : 1;
  if (e.metaKey && /^Arrow(Up|Down)$/.test(e.key)) by *= 99;
  // The rest, such as Alt and an arrow to go back, is the browser's.
  else if (e.altKey || e.metaKey || (e.ctrlKey && !/^(Home|End)$/.test(e.key))) return;
  if (!by) return;
  e.preventDefault();
  // A held key goes on once the file it went to is there.
  if (!(e.repeat && jump)) go(near(aim() + by));
});
// The wheel turns one page at a time. Left to the browser, a wheel that's rolled on and on stopped between two pages,
// was pulled back, and started over. Rolled on, it goes from page to page, a little faster.
let rolled = 0, rolledAt = 0, turned = 0;
addEventListener('wheel', (e) => {
  if (phone || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return;
  const by = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * [1, 33, innerHeight][e.deltaMode], t = performance.now();
  // A page that's larger than the window scrolls by itself until its end.
  const large = e.target.closest?.('.fit.large');
  if (large && (by > 0 ? large.scrollTop + large.clientHeight < large.scrollHeight - 1 : large.scrollTop > 0)) return;
  e.preventDefault();
  if (!by) return;
  const fresh = t - rolledAt > 150 || Math.sign(by) !== Math.sign(rolled || by);
  rolledAt = t;
  if (fresh) rolled = turned = 0;
  const notch = Math.abs(e.deltaY) >= 80 || e.deltaMode > 0;
  // What comes while a page is on its way isn't saved up, but for a turn of its own.
  if (jump || t - landed < 70) { if (jump && fresh && notch) more = Math.sign(by) === -Math.sign(more) ? Math.sign(by) : Math.max(-3, Math.min(3, more + Math.sign(by))); rolled = 0; return; }
  rolled += by;
  // A touchpad goes on by itself after the fingers have left it, which shouldn't take two pages.
  if (Math.abs(rolled) < (notch ? 1 : turned ? 450 : 30)) return;
  go(near(aim() + Math.sign(rolled)), turned ? 300 : 420);
  rolled = 0; turned++;
}, { passive: false });
glass.addEventListener('focusin', (e) => { if (phone) return; glass.scrollTop = 0; const s = e.target.closest('section'); if (s && e.target.matches(':focus-visible')) go([...seen.children].indexOf(s)); });
const pages = [...seen.children];
const FOOT = 62, HEAD = 58;
const goal = () => { const w = Math.min(1200, innerWidth * .82); return { w, h: Math.min(w * .6, innerHeight - HEAD - FOOT - 44) }; };
let told = '', drawn = '', then = 0;
function frame(t) {
  requestAnimationFrame(frame);
  const W = innerWidth, H = innerHeight, { w, h } = goal(), k = still ? 1 : 1 - Math.exp(-Math.min(100, t - then) / 105);
  then = t;
  now.w += (w - now.w) * k; now.h += (h - now.h) * k;
  if (!held) { now.x += (0 - now.x) * k; now.y += (0 - now.y) * k; }
  if (told !== w + ',' + h) { told = w + ',' + h; glass.style.setProperty('--w', w + 'px'); glass.style.setProperty('--h', h + 'px'); requestAnimationFrame(size); }
  // Two files at most show: the one that goes, and the one that comes in from the side.
  const p = Math.min(FILES.length - 1, Math.max(0, scrollY / H));
  let from = Math.floor(p), to = Math.ceil(p), part = p - from;
  if (jump) { const j = Math.min(1, (t - jump.since) / jump.lasts); part = 1 - (1 - j) ** 3; ({ from, to } = jump); if (j === 1) { jump = null; landed = t; if (more) { const by = Math.sign(more); more -= by; go(near(to + by), 300); } } }
  if (part < .004) to = from; else if (part > .996) from = to;
  if (from === to) part = 0;
  const same = [W, H, from, to, part.toFixed(4), now.w.toFixed(1), now.h.toFixed(1), now.x.toFixed(1), now.y.toFixed(1)].join();
  if (same === drawn) return;
  drawn = same;
  glass.style.width = now.w + 'px'; glass.style.height = now.h + 'px';
  glass.style.transform = `translate(${(W - now.w) / 2 + now.x}px,${(HEAD + H - FOOT - now.h) / 2 + now.y}px)`;
  seen.style.transform = `translate(${-now.x - (w - now.w) / 2}px,${-now.y - (h - now.h) / 2}px)`;
  const side = Math.sign(to - from);
  pages.forEach((e, n) => {
    e.style.visibility = n === from || n === to ? 'visible' : 'hidden';
    if (n === from) e.style.transform = `translateX(${-side * part * w}px)`; else if (n === to) e.style.transform = `translateX(${side * (1 - part) * w}px)`;
  });
  raws.forEach((e, n) => { const on = n === from ? 1 : n === to ? part : 0; e.style.visibility = on ? 'visible' : 'hidden'; e.style.opacity = on; e.style.zIndex = n === to ? 1 : 0; });
  const i = part < .5 ? from : to;
  if (i === at0) return;
  at0 = i;
  // The first page has the files to pick from. The tabs come with them, and the code gets clearer.
  document.body.classList.toggle('calm', i === 0); document.body.classList.toggle('last', i === FILES.length - 1);
  $('bar').innerHTML = `<div class="box">${art('search')}${KINDS[i] ? title(i) : '<b>Paperview</b>'}</div><div class="keys" aria-hidden="true">${art('least')}${art('most')}${art('shut')}</div>`;
  hush();
  for (const all of [tabs, dots]) all.forEach((b, n) => b && (n === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
}
if (phone) stack(); else requestAnimationFrame(frame);

// On a phone: a stretch of each file's code, and its window over it.
function stack() {
  pages.forEach((page, i) => {
    const card = document.createElement('section'), win = document.createElement('div');
    card.className = 'card'; win.className = 'win';
    if (tabs[i]) win.append(Object.assign(document.createElement('h2'), { className: 'name', innerHTML: title(i) }));
    page.className += ' page'; win.append(page);
    if (TELLS[i]) win.append(Object.assign(document.createElement('p'), { className: 'tell', textContent: TELLS[i] }));
    card.append(raws[i], win); document.querySelector('main').before(card);
  });
  glass.remove(); $('files').remove(); $('steps').remove(); $('raws').remove();
  document.querySelector('.what').textContent = 'Tap a file to open it.';
  $('kinds').insertAdjacentHTML('afterend', '<p class="where">Paperview runs on Windows and Linux computers, not on phones.</p>');
  requestAnimationFrame(() => size());
}

// ---------- the files themselves ----------
$('bars').innerHTML = Array.from({ length: 40 }, (_, i) => `<i style="width:${2 + ((i * 7 + 3) % 4)}px;margin-right:${2 + ((i * 5) % 3)}px"></i>`).join('');

// Small notes beside what can be tried. Each goes once it has been.
const notes = {};
function note(name, host, text) { const n = notes[name] = document.createElement('div'); n.className = 'cue ' + name; n.textContent = text; host.append(n); }
const tried = (name) => notes[name]?.classList.add('gone');
if (!phone) { note('file', $('bars').closest('.fit'), 'The code behind is this same file'); note('sign', document.querySelector('.hire .rule'), 'Sign here'); note('next', $('slide'), 'Click for the next slide'); }
const ink = $('ink'), g = ink.getContext('2d');
let pen = null;
const fit = () => { const k = devicePixelRatio || 1; ink.width = ink.offsetWidth * k; ink.height = ink.offsetHeight * k; g.scale(k, k); Object.assign(g, { lineWidth: 3.5, lineCap: 'round', lineJoin: 'round', strokeStyle: '#24418f' }); };
const spot = (e) => { const r = ink.getBoundingClientRect(), k = ink.offsetWidth / r.width; return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k }; };
ink.onpointerdown = (e) => { tried('sign'); pen = spot(e); pen.m = pen; ink.setPointerCapture(e.pointerId); };
ink.onpointermove = (e) => { if (!pen) return; const n = spot(e), m = { x: (pen.x + n.x) / 2, y: (pen.y + n.y) / 2 }; g.beginPath(); g.moveTo(pen.m.x, pen.m.y); g.quadraticCurveTo(pen.x, pen.y, m.x, m.y); g.stroke(); pen = { ...n, m }; };
ink.onpointerup = ink.onpointercancel = () => (pen = null);

const ROWS = [['What', 'Who paid', 'Amount', 'Each'], ['Train, there and back', 'Mia', 108, 36], ['Cabin, two nights', 'Sam', 240, 80], ['Boat for the day', 'Leo', 90, 30], ['Food', 'Mia', 75, 25], ['Ice cream', 'Everyone', 27, 9]];
$('grid').innerHTML = `<table><tr><th></th>${[...'ABCD'].map((c) => `<th>${c}</th>`).join('')}</tr>${ROWS.map((r, y) => `<tr><th>${y + 1}</th>${r.map((v) => `<td${typeof v === 'number' ? ' class="n"' : ''}>${v}</td>`).join('')}</tr>`).join('')}</table>`;
if (!phone) {
  const wrap = document.createElement('div'); wrap.className = 'spot';
  wrap.append($('grid').firstElementChild); $('grid').append(wrap);
  note('sum', wrap, 'Drag across the numbers');
  notes.sum.setAttribute('role', 'status');
}
const cells = [...document.querySelectorAll('.n')]; let from = -1;
const pick = (a, b) => { const [ax, ay, bx, by] = [a % 2, a >> 1, b % 2, b >> 1]; let s = 0; cells.forEach((c, i) => { const on = i % 2 >= Math.min(ax, bx) && i % 2 <= Math.max(ax, bx) && i >> 1 >= Math.min(ay, by) && i >> 1 <= Math.max(ay, by); c.classList.toggle('on', on); if (on) s += +c.textContent; }); if (!phone) notes.sum.textContent = 'Total: ' + s; };
if (phone) $('grid').onclick = (e) => {
  if (!cells.includes(e.target)) return;
  e.target.classList.toggle('on');
  const on = cells.filter((c) => c.classList.contains('on'));
  $('grid').closest('.win').querySelector('.tell').textContent = on.length ? 'Total: ' + on.reduce((n, c) => n + +c.textContent, 0) : TELLS[3];
};
else $('grid').onpointerdown = (e) => { from = cells.indexOf(e.target); if (from >= 0) { e.preventDefault(); pick(from, from); } };
$('grid').onpointerover = (e) => { const i = cells.indexOf(e.target); if (from >= 0 && i >= 0) pick(from, i); };
addEventListener('pointerup', () => (from = -1));

const SLIDES = [['Ideas for Saturday', 'Vote before Friday'], ['If it is sunny', 'The boat, the waterfall, then the boat again'], ['If it rains', 'Board games, and Leo makes pancakes']]; let at = -1;
const next = () => { at = (at + 1) % 3; $('slide').querySelector('h2').textContent = SLIDES[at][0]; $('slide').querySelector('p').textContent = SLIDES[at][1]; };
next(); $('slide').onclick = () => { tried('next'); next(); }; $('slide').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('slide').onclick(); } };

const paint = (c, t) => { const { width: w, height: h } = c.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2); if (!w) return; if (c.width !== Math.round(w * k) || c.height !== Math.round(h * k)) { c.width = Math.round(w * k); c.height = Math.round(h * k); } lake(c.getContext('2d'), c.width, c.height, t); };
let run = 0, time = 0, last = 0;
const roll = (t) => { time = (time + (t - last) / 1000) % 9; last = t; paint($('film'), time * 2); run = requestAnimationFrame(roll); };
$('film').onclick = $('play').onclick = () => { if (run) { cancelAnimationFrame(run); run = 0; $('play').hidden = false; $('play').style.display = ''; } else { last = performance.now(); run = requestAnimationFrame(roll); $('play').style.display = 'none'; } };

$('list').insertAdjacentHTML('beforeend', [['Rain jacket', 1], ['Warm jumper', 1], ['Swimming things', 0], ['Sun cream', 1], ['Snacks, a lot of chocolate', 0], ['Speaker', 0]].map(([t, on]) => `<label><input type="checkbox"${on ? ' checked' : ''}><span>${t}</span></label>`).join(''));
var size = () => { fit(); paint($('photo'), 6); paint($('film'), time * 2); };

// ---------- what can be done with them ----------
let reading = null;
function hush() { if (!reading) return; speechSynthesis.cancel(); reading.setAttribute('aria-pressed', 'false'); reading = null; }
addEventListener('pagehide', hush);
const DO = {
  edit: ['Edit', (page, b) => {
    const on = page.classList.toggle('editing');
    for (const e of page.querySelectorAll('.ticket :is(b, header span), .list :is(h2, span)')) {
      if (!on) { e.removeAttribute('contenteditable'); continue; }
      e.spellcheck = false;
      try { e.contentEditable = 'plaintext-only'; } catch { e.contentEditable = 'true'; }
    }
    b.lastChild.textContent = on ? 'Done' : 'Edit';
    if (on) page.querySelector('[contenteditable]').focus({ preventScroll: true });
  }],
  mark: ['Sign', () => {
    tried('sign');
    fit();
    const w = Math.min(ink.offsetWidth * .5, 340), x = ink.offsetWidth * .08, y = ink.offsetHeight * .9, h = Math.min(ink.offsetHeight * .6, 100);
    const at = (t) => [x + w * t + h * .22 * Math.sin(t * 27), y - h * (.34 + (.62 - .5 * t) * Math.sin(t * 27 + 1.1) * (.55 + .45 * Math.sin(t * 9 + 1.6)))];
    const from = performance.now(); let drawn = 0;
    const step = (now) => {
      const end = still ? 1 : Math.min(1, (now - from) / 900);
      g.beginPath(); g.moveTo(...at(drawn));
      while (drawn < end) g.lineTo(...at(drawn = Math.min(end, drawn + .004)));
      g.stroke();
      if (end < 1 && !pen) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }],
  aloud: ['Read aloud', (page, b) => {
    const again = reading === b;
    hush();
    if (again) return;
    const says = new SpeechSynthesisUtterance(page.querySelector('.sheet').innerText);
    says.lang = 'en-GB'; says.onend = says.onerror = () => { if (reading === b) hush(); };
    reading = b; b.setAttribute('aria-pressed', 'true'); speechSynthesis.speak(says);
  }],
};
[, ['edit', 'aloud'], ['mark', 'aloud'], [], ['aloud'], [], null, ['edit', 'aloud']].forEach((does, i) => {
  if (!does) return;
  const page = pages[i], row = document.createElement('div');
  row.className = 'tools';
  const button = (into, html, label, act) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = html; if (label) b.setAttribute('aria-label', label); b.onclick = () => act(b); into.append(b); return b; };
  for (const n of does) if (n !== 'aloud' || window.speechSynthesis) button(row, `${art(n)}<span>${DO[n][0]}</span>`, '', (b) => DO[n][1](page, b));
  if (!phone) {
    const zoom = document.createElement('div'), area = page.querySelector('.fit'); let z = 100;
    const to = (n) => { z = Math.min(200, Math.max(50, n)); area.style.setProperty('--z', z / 100); area.classList.toggle('large', z > 100); shown.textContent = z + '%'; };
    zoom.className = 'zoom';
    button(zoom, art('less'), 'Smaller', () => to(z - 10));
    const shown = button(zoom, '100%', 'Back to 100%', () => to(100));
    button(zoom, art('more'), 'Larger', () => to(z + 10));
    row.append(zoom);
  }
  if (row.childElementCount) page.prepend(row);
});
$('list').addEventListener('click', (e) => { if (e.target.isContentEditable) e.preventDefault(); });

// ---------- getting it ----------
const linux = /Linux/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent);
const SYSTEMS = ['windows', 'linux'];
function choose(name) {
  for (const s of SYSTEMS) { const on = s === name, tab = $(s + '-tab'); tab.setAttribute('aria-selected', on); tab.tabIndex = on ? 0 : -1; $(s + '-box').classList.toggle('on', on); $(s + '-box').inert = !on; }
  $('start').classList.toggle('away', name !== 'windows');
}
for (const s of SYSTEMS) {
  $(s + '-tab').onclick = () => choose(s);
  $(s + '-tab').onkeydown = (e) => { if (/^Arrow(Left|Right)$/.test(e.key)) { const to = SYSTEMS.find((x) => x !== s); choose(to); $(to + '-tab').focus(); } };
}
const show = (e, name) => { e?.preventDefault(); choose(name); $('get').showModal(); $(name + '-tab').focus(); };
choose(linux ? 'linux' : 'windows');
for (const a of document.querySelectorAll('[data-get]')) a.onclick = (e) => show(e, linux ? 'linux' : 'windows');
// It doesn't run on a phone, so the page goes to a computer instead.
if (phone && !/Windows|X11|CrOS/.test(navigator.userAgent)) for (const a of document.querySelectorAll('[data-get]')) {
  a.textContent = 'Send to my computer'; a.href = location.pathname; a.setAttribute('role', 'button');
  a.onclick = async (e) => {
    e.preventDefault();
    const url = location.origin + location.pathname;
    try { if (navigator.share) return await navigator.share({ title: 'Paperview', url }); await navigator.clipboard.writeText(url); a.textContent = 'Link copied'; } catch (x) { if (x.name === 'AbortError') return; a.textContent = 'Copy the address'; }
    setTimeout(() => (a.textContent = 'Send to my computer'), 2500);
  };
}
// Nothing is downloaded before this. The box stays, as it says what to do next.
const what = $('windows-what').innerHTML;
$('start').onclick = () => { $('get-title').textContent = 'Paperview is downloading'; $('windows-what').innerHTML = 'Open <b>Paperview-Setup.exe</b> when it has arrived.'; $('start').classList.add('away'); };
$('get').onclose = () => { $('get-title').textContent = 'Download Paperview'; $('windows-what').innerHTML = what; };
// The README leads straight to a box.
if (['#windows', '#linux'].includes(location.hash)) show(null, location.hash.slice(1));
if (location.hash === '#download') show(null, linux ? 'linux' : 'windows');
// Browsers that don't know closedby yet.
if (!('closedBy' in HTMLDialogElement.prototype)) for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', (e) => {
  if (e.target !== d) return;
  const r = d.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
});
let clear = 0;
$('copy').onclick = async () => {
  clearTimeout(clear);
  try { await navigator.clipboard.writeText($('command').textContent); $('copy').textContent = 'Copied'; } catch { getSelection().selectAllChildren($('command')); $('copy').textContent = 'Press Ctrl+C'; }
  clear = setTimeout(() => ($('copy').textContent = 'Copy'), 2000);
};
