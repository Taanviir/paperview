// The Open panel's page: one box to find any file or folder, on Windows or in WSL.

const $ = (id) => document.getElementById(id);
const { toWindows, fromWindows, split, asFolder, parent } = PickerPaths;
const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare;
const MAX_ROWS = 300;

const panel = { mode: 'open', twins: [], distro: null, places: null, lists: new Map(), choices: [], pick: 0, updated: null };

window.api.onShow(async (start, mode, twins) => {
  Object.assign(panel, { mode, twins });
  panel.lists.clear();
  panel.places = window.api.places();
  document.body.classList.toggle('compare', mode === 'compare');
  $('path').placeholder = mode === 'compare' ? 'Pick a file to compare with' : 'Type a path, or pick a place';
  if (!$('picker').open) $('picker').showModal();
  if (twins.length) return setPath('');
  goTo(start || localStorage.getItem('last') || (await panel.places).home);
});

// Shows what's in a folder, given as a Windows path.
function goTo(dir) {
  const { distro, text } = fromWindows(dir);
  panel.distro = distro;
  setPath(asFolder(text));
}

function setPath(text) {
  $('path').value = text;
  $('path').focus();
  $('path').setSelectionRange(text.length, text.length);
  update();
}

const update = () => (panel.updated = list());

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
  const path = dir && toWindows(dir, panel.distro);
  if (!path) return showPlaces(text, stale);
  $('where').hidden = false;
  $('where').textContent = panel.distro || 'Windows';
  if (!panel.lists.has(path)) panel.lists.set(path, window.api.list(path));
  const found = await panel.lists.get(path);
  if (stale()) return;
  if (!found) return show([], `There is no folder ${dir}`);

  const start = part.toLowerCase();
  const matches = (names) => names
    .filter((n) => n.toLowerCase().startsWith(start) && (start.startsWith('.') || !n.startsWith('.')))
    .sort(byName);
  const up = parent(dir);
  show([
    ...(part || panel.mode === 'compare' ? [] : [{ open: path, label: `Open ${dir}`, icon: 'folder', here: true }]),
    ...(part || !up ? [] : [{ into: up, label: '..', icon: 'folder' }]),
    ...matches(found.dirs).map((n) => ({ into: asFolder(dir + n), open: panel.mode === 'compare' ? null : path + n, label: n, icon: 'folder' })),
    ...matches(found.files).map((n) => ({ open: path + n, label: n, icon: FileTypes.kindOf(n) })),
  ], part ? `Nothing in ${dir} starts with "${part}"` : `${dir} is empty`);
}

// Nothing typed, or not a path: the places to start from, narrowed by what's typed.
async function showPlaces(query, stale) {
  const p = await panel.places;
  if (stale()) return;
  $('where').hidden = true;
  const name = (dir) => dir.split('\\').filter(Boolean).pop();
  const shown = (dir) => { const { distro, text } = fromWindows(dir); return distro ? `${text} in ${distro}` : text; };
  const all = [
    ...panel.twins.map((f) => ({ open: f, label: f.split('\\').slice(-2).join(' / '), icon: FileTypes.kindOf(f), where: 'Same name, next folder' })),
    ...p.recent.slice(0, 6).map((d) => ({ open: panel.mode === 'compare' ? null : d, goTo: d, label: name(d), icon: 'recent', where: shown(d) })),
    ...[p.home, ...p.folders].map((d) => ({ goTo: d, label: d === p.home ? 'Home' : name(d), icon: 'folder', where: d })),
    ...p.drives.map((d) => ({ goTo: d, label: d, icon: 'drive', where: 'Drive' })),
    ...p.distros.map((d) => ({ distro: d, label: d, icon: 'drive', where: 'WSL' })),
  ];
  const q = query.toLowerCase();
  show(all.filter((c) => (c.label + ' ' + c.where).toLowerCase().includes(q)), 'No place matches. Type a path, such as C:\\ or /home.');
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
    li.onclick = () => (c.into && !c.here ? enter(i) : choose(i));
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
  if (c?.distro) {
    panel.distro = c.distro;
    $('path').placeholder = `Starting ${c.distro}…`;
    const home = await window.api.wslHome(c.distro);
    $('path').placeholder = $('path').getAttribute('aria-label');
    if (panel.distro === c.distro) setPath(asFolder(home));
  } else if (c?.goTo) goTo(c.goTo);
  else if (c?.into) setPath(c.into);
}

// Enter: open it. Places without a folder of their own to open, and "..", are gone into.
async function choose(i = panel.pick) {
  const c = panel.choices[i];
  if (!c) return;
  if (!c.open) return enter(i);
  const wrong = await window.api.pick(c.open);
  if (wrong) return show([], wrong);
  localStorage.setItem('last', c.icon === 'folder' || c.icon === 'recent' ? c.open : c.open.slice(0, c.open.lastIndexOf('\\') + 1));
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
$('where').onclick = () => setPath('');
$('browse-files').onclick = () => window.api.browse(false);
$('browse-folders').onclick = () => window.api.browse(true);
$('picker').addEventListener('click', (e) => e.target === $('picker') && window.api.close());
$('picker').addEventListener('cancel', (e) => { e.preventDefault(); window.api.close(); });
for (const type of ['dragover', 'drop']) document.addEventListener(type, (e) => e.preventDefault());
