// The Open panel's page: one box to find any file or folder, on Windows or in WSL.

const $ = (id) => document.getElementById(id);
const { toWindows, fromWindows, split, asFolder, parent } = PickerPaths;
const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare;
const MAX_ROWS = 300;
if (window.api.linux) {
  document.documentElement.classList.add('linux');
  $('where').title = 'Usual, pinned and recent folders';
}

const panel = { mode: 'open', twins: [], distro: null, places: null, folders: Promise.resolve([]), lists: new Map(), start: null, choices: [], pick: 0, updated: null };
// Whether it's a file that's asked for, and folders are only the way to it.
const takesFile = () => ['compare', 'pages', 'beside', 'save'].includes(panel.mode);
const saves = () => panel.mode === 'save';

window.api.onShow(async (start, mode, twins, count, typed, verb) => {
  Object.assign(panel, { mode, twins, verb });
  panel.lists.clear();
  panel.places = window.api.places();
  panel.folders = window.api.folders();
  document.body.classList.toggle('compare', takesFile() && !saves());
  document.body.classList.toggle('move', mode === 'move' || saves());
  panel.hint = { compare: 'Pick a file to compare with', beside: 'Pick a file to show beside this one', pages: 'Pick a PDF to add the pages of', save: 'Type a name, or a folder\'s name', move: `Move ${count === 1 ? 'it' : count + ' items'} to: type a folder's name or a path` }[mode] || 'Type a folder\'s name or a path';
  $('path').placeholder = panel.hint;
  if (!$('picker').open) $('picker').showModal();
  if (saves()) {
    const [dir, name] = split(start);
    panel.name = name;
    return goTo(dir);
  }
  if (typed) return setPath(typed);
  if (twins.length) return setPath('');
  goTo(start || localStorage.getItem('last') || (await panel.places).home);
  panel.start = $('path').value;
  // Selected, so a name typed now is looked for everywhere, while Tab and End carry on from here.
  $('path').select();
});
window.api.onFoldersChanged(() => {
  panel.folders = window.api.folders();
  if (panel.pick === 0) update();
});

// Shows what's in a folder, given as a Windows path.
function goTo(dir) {
  const { distro, text } = fromWindows(dir);
  panel.distro = distro;
  setPath(asFolder(text));
}

function setPath(text) {
  const named = saves() && /[\\/]$/.test(text) ? text + panel.name : text;
  $('path').value = named;
  $('path').focus();
  $('path').setSelectionRange(text.length, named === text ? text.length : named.length - extOf(panel.name).length);
  if (named !== text) $('path').scrollLeft = $('path').scrollWidth;  // the whole name, after a long path
  update();
}

const update = () => (panel.updated = list());

// ---------- saving a copy ----------

const extOf = (name) => /[^.]\.[^.]+$/.exec(name)?.[0].slice(1) || '';
const withExt = (name) => { const ext = extOf(panel.name); return name.toLowerCase().endsWith(ext.toLowerCase()) ? name : name + ext; };
// The file it would be, and with a name that's taken, one that's free first.
function saveRows(path, name, { files, dirs }) {
  const taken = new Set([...files, ...dirs].map((n) => n.toLowerCase()));
  const row = (n, verb, sure) => ({ save: path + n, sure, label: `${verb} ${n}`, icon: FileTypes.iconOf(n), here: true, where: `in ${nameOf(path)}` });
  if (!taken.has(name.toLowerCase())) return [row(name, panel.verb)];
  const ext = extOf(name), bare = name.slice(0, name.length - ext.length);
  let n = 2;
  while (taken.has(`${bare} (${n})${ext}`.toLowerCase())) n++;
  return [row(`${bare} (${n})${ext}`, panel.verb), ...(files.some((f) => f.toLowerCase() === name.toLowerCase()) ? [row(name, 'Replace', true)] : [])];
}
// A name typed goes along to another folder, unless it was the start of that one's.
function keepName(to = '') {
  const part = split($('path').value)[1].trim();
  if (saves() && part && !to.toLowerCase().startsWith(part.toLowerCase())) panel.name = withExt(part);
}

async function list() {
  const typed = $('path').value;
  const stale = () => $('path').value !== typed;
  // "Copy as path" in Explorer puts quotes around it.
  let text = typed.trim().replace(/^"|"$/g, '');
  const wsl = fromWindows(text);
  if (wsl.distro && text.split('\\').length > 4) [panel.distro, text] = [wsl.distro, wsl.text];
  if (/^~(?=[\\/]|$)/.test(text)) {
    const home = panel.distro ? await window.api.wslHome(panel.distro) : (await panel.places).home;
    text = home + (text.slice(1) || '/');
  }
  if (/^([a-z]:|\\\\)/i.test(text)) panel.distro = null;
  if (text.startsWith('/') && !panel.distro) panel.distro = (await panel.places).distros[0] || null;
  if (stale()) return;
  if (/^[a-z]:$/i.test(text)) text += '\\';

  const [dir, part] = split(text);
  const path = toWindows(dir, panel.distro, window.api.linux);
  if (!path) return showPlaces(text, stale);
  $('where').hidden = false;
  $('where').textContent = window.api.linux ? 'Places' : panel.distro || 'Windows';
  if (!panel.lists.has(path)) panel.lists.set(path, window.api.list(path));
  const found = await panel.lists.get(path);
  // Moving something, the pinned folders come first until something is typed.
  const pinned = panel.mode === 'move' && typed === panel.start ? pins(await panel.places).filter((c) => asFolder(c.goTo) !== path) : [];
  if (stale()) return;
  panel.dir = path;
  if (saves()) {
    const name = withExt(part || panel.name);
    if (found === null) return show([{ save: path + name, sure: true, label: `${panel.verb} ${name}`, icon: 'newFolder', here: true, where: `in a new folder, ${nameOf(dir)}` }]);
    if (found.dirs) {
      const up = parent(dir), starts = found.dirs.filter((n) => n.toLowerCase().startsWith(part.toLowerCase()));
      const dirs = part && starts.length ? starts : found.dirs.filter((n) => !n.startsWith('.'));
      return show([...saveRows(path, name, found), ...(up ? [{ into: up, label: '..', icon: 'folder' }] : []), ...dirs.sort(byName).map((n) => ({ into: asFolder(dir + n), label: n, icon: 'folder' }))]);
    }
  }
  if (!found?.dirs) return show([], found ? `${dir} could not be read` : `There is no folder ${dir}`);

  const start = part.toLowerCase();
  const matches = (names) => names
    .filter((n) => n.toLowerCase().startsWith(start) && (start.startsWith('.') || !n.startsWith('.')))
    .sort(byName);
  const up = parent(dir);
  show([
    ...pinned,
    ...(part || takesFile() ? [] : [{ open: path, label: `${panel.mode === 'move' ? 'Move here:' : 'Open'} ${dir}`, icon: 'folder', here: true }]),
    ...(part || !up ? [] : [{ into: up, label: '..', icon: 'folder' }]),
    ...matches(found.dirs).map((n) => ({ into: asFolder(dir + n), open: takesFile() ? null : path + n, label: n, icon: 'folder' })),
    ...(panel.mode === 'move' ? [] : matches(found.files).filter((n) => panel.mode !== 'pages' || FileTypes.kindOf(n) === 'pdf')).map((n) => ({ open: path + n, label: n, icon: FileTypes.iconOf(n) })),
  ], part ? `Nothing in ${dir} starts with "${part}"` : `${dir} is empty`);
}

const nameOf = (dir) => dir.split(/[\\/]/).filter(Boolean).pop() || dir;
const shown = (dir) => { const { distro, text } = fromWindows(dir); return distro ? `${text} in ${distro}` : text; };
const pins = (places) => places.pinned.map((d) => ({ open: takesFile() ? null : d, goTo: d, label: nameOf(d), icon: 'pin', where: shown(d) }));

// Nothing typed, or not a path: the places to start from, narrowed by what's typed.
async function showPlaces(query, stale) {
  const p = await panel.places;
  if (stale()) return;
  $('where').hidden = true;
  const all = [
    ...panel.twins.map((f) => ({ open: f, label: nameOf(f), icon: FileTypes.iconOf(f), where: nameOf(split(f)[0]) })),
    ...pins(p),
    ...p.recent.filter((d) => !p.pinned.includes(d)).slice(0, 6).map((d) => ({ open: takesFile() ? null : d, goTo: d, label: nameOf(d), icon: 'recent', where: shown(d) })),
    ...[p.home, ...p.folders].map((d) => ({ goTo: d, label: d === p.home ? 'Home' : nameOf(d), icon: 'folder', where: d })),
    ...p.drives.map((d) => ({ goTo: d, label: d, icon: 'drive', where: 'Drive' })),
    ...p.distros.map((d) => ({ distro: d, label: d, icon: 'drive', where: 'WSL' })),
  ];
  const q = query.toLowerCase();
  const places = all.filter((c) => (c.label + ' ' + c.where).toLowerCase().includes(q));
  const found = q ? await findFolders(q, [...p.pinned, ...p.recent]) : [];
  if (stale()) return;
  const has = new Set(found.map((c) => c.goTo));
  // Only a name: also for the folder it was about to go to.
  const here = saves() && q && panel.dir && (await panel.lists.get(panel.dir));
  if (stale()) return;
  show([...found, ...places.filter((c) => !has.has(c.goTo)), ...(here?.dirs ? saveRows(panel.dir, withExt(query), here) : [])], 'No folder found. Type more of its name, or a path such as ' + (window.api.linux ? '/home.' : 'C:\\ or /home.'));
}

// Folders anywhere with these letters in their path, best first. One pinned or opened before beats
// others that match as well.
async function findFolders(q, recent) {
  const before = new Set(recent);
  const lower = await lowered();
  const best = [];
  for (const [dir, low] of lower) {
    const score = nameScore(q, low);
    if (score >= 0) best.push([score + (before.has(dir) ? 15 : 0), dir]);
  }
  best.sort((a, b) => b[0] - a[0]);
  // Scattered letters are worth showing only when nothing matches better.
  const good = best[0]?.[0] >= IN_A_ROW ? best.filter(([score]) => score >= IN_A_ROW) : best;
  return good.slice(0, 40).map(([, dir]) => {
    const { distro, text } = fromWindows(dir);
    const [up, name] = split(text);
    return { open: takesFile() ? null : dir, goTo: dir, label: name, icon: before.has(dir) ? 'recent' : 'folder', where: distro ? `${up} in ${distro}` : up };
  });
}

// The folders beside their lower-case paths as shown, made once for each list.
let loweredFrom, loweredList;
async function lowered() {
  const folders = await panel.folders;
  if (folders !== loweredFrom) {
    loweredFrom = folders;
    loweredList = [...new Set([...(await panel.places).pinned, ...(await panel.places).recent, ...folders])].map((d) => [d, fromWindows(d).text.toLowerCase()]);
  }
  return loweredList;
}

function show(choices, empty) {
  const more = choices.length - MAX_ROWS;
  panel.choices = choices.slice(0, MAX_ROWS);
  panel.pick = 0;
  const items = panel.choices.map((c, i) => {
    const li = document.createElement('li');
    li.role = 'option';
    li.id = 'option-' + i;
    li.className = c.here ? 'here' : '';
    li.innerHTML = `${icon(c.icon)}<span class="label"></span><span class="where"></span>`;
    li.querySelector('.label').textContent = c.label;
    li.querySelector('.where').textContent = c.where || '';
    li.onpointerdown = (e) => e.preventDefault();  // keep focus in the box
    li.onclick = () => (c.into ? enter(i) : choose(i));
    return li;
  });
  const note = (text) => Object.assign(document.createElement('li'), { className: 'none', textContent: text });
  if (!items.length) items.push(note(empty));
  if (more > 0) items.push(note(`${more.toLocaleString()} more. Type the start of a name to narrow them down.`));
  $('list').replaceChildren(...items);
  mark();
}

function mark() {
  const items = $('list').children;
  panel.choices.forEach((_c, i) => items[i].setAttribute('aria-selected', i === panel.pick));
  items[panel.pick]?.scrollIntoView({ block: 'nearest' });
  $('path').setAttribute('aria-activedescendant', panel.choices.length ? 'option-' + panel.pick : '');
}

// Tab, or a click on a folder: show what's in it.
async function enter(i = panel.pick) {
  const c = panel.choices[i];
  if (c?.save) {
    // Tab, with the start of a folder's name typed.
    const part = split($('path').value)[1].toLowerCase(), folder = part ? panel.choices.findIndex((f) => f.into && f.label.toLowerCase().startsWith(part)) : -1;
    return folder < 0 ? undefined : enter(folder);
  }
  if (c) keepName(c.label);
  if (c?.distro) {
    const typed = $('path').value;
    panel.distro = c.distro;
    $('path').placeholder = `Starting ${c.distro}…`;
    const home = await window.api.wslHome(c.distro);
    $('path').placeholder = panel.hint;
    if (panel.distro === c.distro && $('path').value === typed) setPath(asFolder(home));
  } else if (c?.goTo) goTo(c.goTo);
  else if (c?.into) setPath(c.into);
  else if (c?.here) setPath($('path').value);
}

// Enter: open it. Places without a folder of their own to open, and "..", are gone into.
async function choose(i = panel.pick) {
  const c = panel.choices[i];
  if (!c) return;
  if (c.save) {
    const wrong = await window.api.save(c.save, Boolean(c.sure));
    panel.lists.clear();
    return wrong ? show([], wrong) : undefined;
  }
  if (!c.open) return enter(i);
  const wrong = await window.api.pick(c.open);
  if (wrong) return show([], wrong);
  localStorage.setItem('last', ['folder', 'recent', 'pin'].includes(c.icon) ? c.open : split(c.open)[0]);
}

$('path').addEventListener('input', update);
$('path').addEventListener('keydown', async (e) => {
  const n = panel.choices.length;
  if (e.key === 'ArrowDown' && n) panel.pick = (panel.pick + 1) % n;
  else if (e.key === 'ArrowUp' && n) panel.pick = (panel.pick - 1 + n) % n;
  else if ((e.key === 'Tab' && !e.shiftKey) || e.key === 'Enter') {
    e.preventDefault();
    // The list may still be catching up with the typing.
    await panel.updated;
    return e.key === 'Tab' ? enter() : choose();
  } else return;
  e.preventDefault();
  mark();
});
$('where').onclick = () => { keepName(); setPath(''); };
$('browse-files').onclick = () => window.api.browse(false);
$('browse-folders').onclick = async () => { const dir = await window.api.browse(true); if (dir) { keepName(); goTo(dir); } };
$('picker').addEventListener('click', (e) => e.target === $('picker') && window.api.close());
$('picker').addEventListener('cancel', (e) => { e.preventDefault(); window.api.close(); });
for (const type of ['dragover', 'drop']) document.addEventListener(type, (e) => e.preventDefault());
