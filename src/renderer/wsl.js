// Opening folders inside WSL (Ctrl+L).

// ---------- WSL folders ----------

// A picker like an editor's: the Linux path is typed, with the folders under it listed to
// pick from. The chosen folder opens through \\wsl.localhost, as any Windows folder would.
const wsl = { distros: [], distro: null, home: '/', dirs: new Map(), choices: [], pick: 0 };
const wslUnc = (distro, linux) => `\\\\wsl.localhost\\${distro}` + (linux.replace(/\/+$/, '') || '/').replace(/\//g, '\\');

async function findWsl() {
  wsl.distros = await window.api.wslDistros();
  $('btn-wsl').hidden = $('btn-wsl-empty').hidden = !wsl.distros.length;
}

async function openWslPicker() {
  if (!wsl.distros.length) return toast('No WSL distributions are installed.');
  wsl.dirs.clear();
  const saved = localStorage.getItem('wslDistro');
  $('wsl-dialog').showModal();
  if (wsl.distros.length > 1 && !wsl.distros.includes(saved)) return showDistros();
  pickDistro(wsl.distros.includes(saved) ? saved : wsl.distros[0]);
}

function showDistros() {
  wsl.distro = null;
  $('wsl-distro').hidden = true;
  $('wsl-path').value = '';
  $('wsl-path').placeholder = 'Pick a distribution';
  $('wsl-path').focus();
  listWsl(wsl.distros.map((name) => ({ name, label: name, distro: true })));
}

async function pickDistro(name) {
  wsl.distro = name;
  localStorage.setItem('wslDistro', name);
  $('wsl-distro').hidden = false;
  $('wsl-distro').textContent = name;
  $('wsl-distro').disabled = wsl.distros.length < 2;
  const input = $('wsl-path');
  input.placeholder = 'Starting ' + name + '…';
  input.value = '';
  input.focus();
  const home = await busy(window.api.wslHome(name));
  if (wsl.distro !== name) return;
  wsl.home = home;
  input.placeholder = home;
  input.value = (localStorage.getItem('wslPath:' + name) || home).replace(/\/?$/, '/');
  updateWsl();
}

// The typed path splits into the folder to list and the start of a name to match.
async function updateWsl() {
  const input = $('wsl-path');
  const distro = wsl.distro;
  if (!distro) {
    const q = input.value.trim().toLowerCase();
    return listWsl(wsl.distros.filter((n) => n.toLowerCase().includes(q)).map((name) => ({ name, label: name, distro: true })));
  }
  const typed = input.value;
  let value = typed.replace(/^~(?=\/|$)/, wsl.home);
  if (!value.startsWith('/')) value = '/' + value;
  const cut = value.lastIndexOf('/') + 1;
  const dir = value.slice(0, cut);
  const part = value.slice(cut).toLowerCase();
  if (!wsl.dirs.has(distro + dir)) {
    wsl.dirs.set(distro + dir, busy(window.api.listDirs(wslUnc(distro, dir))));
  }
  const names = await wsl.dirs.get(distro + dir);
  if (wsl.distro !== distro || input.value !== typed) return;  // typed on meanwhile
  const hidden = part.startsWith('.');
  const matches = (names || [])
    .filter((n) => (hidden || !n.startsWith('.')) && n.toLowerCase().startsWith(part))
    .sort(byName)
    .map((n) => ({ path: dir + n, label: n + '/' }));
  const here = { path: dir, label: 'Open ' + (dir.replace(/\/$/, '') || '/'), here: true };
  const empty = !names ? `There is no folder ${dir}` : `No folder in ${dir} starts with "${value.slice(cut)}"`;
  listWsl(names ? (part ? matches : [here, ...matches]) : [], empty);
}

function listWsl(choices, empty = '') {
  wsl.choices = choices;
  wsl.pick = 0;
  const items = choices.map((c, i) => {
    const li = document.createElement('li');
    li.role = 'option';
    li.className = c.here ? 'here' : '';
    li.textContent = c.label;
    li.onpointerdown = (e) => e.preventDefault();  // keep focus in the input
    li.onclick = () => (c.distro || c.here ? chooseWsl(i) : enterWsl(i));
    li.ondblclick = () => chooseWsl(i);
    return li;
  });
  if (!items.length && empty) {
    const li = document.createElement('li');
    li.className = 'none';
    li.textContent = empty;
    items.push(li);
  }
  $('wsl-list').replaceChildren(...items);
  markWsl();
}

function markWsl() {
  [...$('wsl-list').children].forEach((li, i) => li.setAttribute('aria-selected', i === wsl.pick && !li.classList.contains('none')));
  $('wsl-list').children[wsl.pick]?.scrollIntoView({ block: 'nearest' });
}

// Tab, or a click on a folder: go into it and list what's inside.
function enterWsl(i = wsl.pick) {
  const c = wsl.choices[i];
  if (!c) return;
  if (c.distro) return pickDistro(c.name);
  $('wsl-path').value = c.path.replace(/\/?$/, '/');
  updateWsl();
}

// Enter, or a double-click: open the folder.
function chooseWsl(i = wsl.pick) {
  const c = wsl.choices[i];
  if (c?.distro) return pickDistro(c.name);
  const path = c ? c.path : $('wsl-path').value;
  const distro = wsl.distro;
  if (!distro || !path) return;
  localStorage.setItem('wslPath:' + distro, path.replace(/\/?$/, '/'));
  $('wsl-dialog').close();
  const dir = wslUnc(distro, path);
  window.api.grantWsl(dir).then(() => openFolder(dir), (e) => toast(e.message, 5000));
}

$('wsl-path').addEventListener('input', updateWsl);
$('wsl-path').addEventListener('keydown', (e) => {
  const n = wsl.choices.length;
  if (e.key === 'ArrowDown' && n) wsl.pick = (wsl.pick + 1) % n;
  else if (e.key === 'ArrowUp' && n) wsl.pick = (wsl.pick - 1 + n) % n;
  else if (e.key === 'Tab' && !e.shiftKey) enterWsl();
  else if (e.key === 'Enter') chooseWsl();
  else if (e.key === 'Backspace' && !$('wsl-path').value && wsl.distros.length > 1) showDistros();
  else return;
  e.preventDefault();
  markWsl();
});
$('wsl-distro').onclick = showDistros;
$('wsl-dialog').addEventListener('click', (e) => e.target === $('wsl-dialog') && $('wsl-dialog').close());

function closeFile() {
  if (!state.path || !confirmDiscard()) return;
  openSeq++;
  state.cleanup?.();
  Object.assign(state, { path: null, kind: null, cleanup: null, view: null, data: null, stamps: [], selected: null });
  closeFind();
  updatePageIndicator();
  window.api.watchFile(null);
  docEl.replaceChildren();
  docEl.style.paddingTop = '';
  document.title = 'Paperview';
  $('text-bar').hidden = true;
  $('empty-msg').textContent = state.root && state.files.length
    ? 'Pick a file from the list on the left.'
    : 'Open a document, slides, an image or a folder, or drop one here.';
  setDocLoaded(false);
  renderList();
}

// F5: read the open file and the folder again.
async function rereadFolder() {
  if (state.path) await openPath(state.path, true);
  const dir = state.root || (state.path && dirName(state.path));
  if (!dir || !(await loadFiles(dir, Boolean(state.root)))) return;
  renderList();
  toast('Read again.', 1500);
}
