// Tabs, as in VS Code. Stepping through the file list reuses one preview tab, shown in
// italics, so arrowing through a folder doesn't pile up tabs. A tab stays once it's
// double-clicked, opened with a middle-click or Ctrl+click, or something is placed on it.
// Only the active tab is drawn; switching opens the file again at its place.

const tabs = { list: [], next: null };  // list: [{ path, kept }]; next: how the next open goes

// The next file opened gets a tab of its own, kept.
function openInNewTab(path) {
  tabs.next = 'new';
  return openPath(path);
}

// Called once a file has opened. before: the file that was open.
function tabOpened(path, before) {
  const how = tabs.next;
  tabs.next = null;
  let i = tabs.list.findIndex((t) => t.path === path);
  if (i < 0) {
    const at = tabs.list.findIndex((t) => t.path === before);
    const preview = how === 'new' ? -1 : at >= 0 && !tabs.list[at].kept ? at : tabs.list.findIndex((t) => !t.kept);
    if (preview >= 0) tabs.list[preview] = { path, kept: false };
    else tabs.list.splice(at + 1, 0, { path, kept: false });
    i = tabs.list.findIndex((t) => t.path === path);
  }
  if (how === 'new') tabs.list[i].kept = true;
  drawTabs();
}

function keepTab(path = state.path) {
  const t = tabs.list.find((x) => x.path === path);
  if (t && !t.kept) { t.kept = true; drawTabs(); }
}

// After a rename, the tab follows the file.
function renameTab(from, to) {
  for (const t of tabs.list) if (t.path === from) t.path = to;
  drawTabs();
}

async function closeTab(path) {
  if (!(await endEditing(path))) return;
  const i = tabs.list.findIndex((t) => t.path === path);
  if (i < 0) return;
  if (path !== state.path) {
    tabs.list.splice(i, 1);
    return drawTabs();
  }
  if (!confirmDiscard()) return;
  state.stamps = [];
  const next = tabs.list[i + 1] || tabs.list[i - 1];
  tabs.list.splice(i, 1);
  if (next) await openPath(next.path);
  else closeFile();
  drawTabs();
}

function stepTab(delta) {
  if (browsing() && state.path) return leaveFolder();
  const n = tabs.list.length;
  if (n < 2) return;
  const i = tabs.list.findIndex((t) => t.path === state.path);
  openPath(tabs.list[(i + delta + n) % n].path);
}

function drawTabs() {
  const bar = $('tabs');
  bar.hidden = !tabs.list.length;
  const active = browsing() ? null : state.path;
  // Two versions of a report have the same name; their folders tell them apart.
  const names = tabs.list.map((t) => baseName(t.path));
  bar.replaceChildren(...tabs.list.map((t, i) => {
    const tab = document.createElement('div');
    tab.className = 'tab' + (t.path === active ? ' active' : '') + (t.kept ? '' : ' preview') + (edit.files.get(t.path)?.dirty ? ' dirty' : '');
    tab.role = 'tab';
    tab.setAttribute('aria-selected', t.path === active);
    tab.title = t.path + (t.kept ? '' : '\nPreview: double-click to keep it open') + (edit.files.get(t.path)?.dirty ? '\nNot saved' : '');
    tab.dataset.path = t.path;
    tab.innerHTML = `${icon(kindOf(t.path))}<span class="name"></span><span class="in"></span><button class="close" tabindex="-1" aria-label="Close" title="Close (Ctrl+W)">×</button>`;
    tab.querySelector('.name').textContent = names[i];
    const twin = names.some((n, j) => j !== i && n === names[i]);
    if (twin) tab.querySelector('.in').textContent = baseName(dirName(t.path));
    else tab.querySelector('.in').remove();
    return tab;
  }));
  bar.querySelector('.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

$('tabs').addEventListener('click', (e) => {
  const tab = e.target.closest('.tab');
  if (!tab) return;
  if (e.target.closest('.close')) closeTab(tab.dataset.path);
  else if (tab.dataset.path !== state.path) openPath(tab.dataset.path);
  else if (browsing()) leaveFolder();
});
$('tabs').addEventListener('auxclick', (e) => {
  const tab = e.target.closest('.tab');
  if (tab && e.button === 1) closeTab(tab.dataset.path);
});
$('tabs').addEventListener('dblclick', (e) => {
  const tab = e.target.closest('.tab');
  if (tab) keepTab(tab.dataset.path);
});
// The wheel moves along the strip when there are more tabs than fit.
$('tabs').addEventListener('wheel', (e) => {
  if (e.ctrlKey || !e.deltaY) return;
  e.preventDefault();
  $('tabs').scrollLeft += e.deltaY;
}, { passive: false });
