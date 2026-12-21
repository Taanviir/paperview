// HTML files as pages. The page is a view of its own (src/web) that the main process lays
// over #web-slot; the file's code is drawn underneath, for Code, Compare and find.

const web = { path: null, code: localStorage.getItem('htmlAs') === 'code', zoom: 1, visible: false, note: null, sites: [] };

const webShown = () => state.kind === 'html' && !compare && !state.presenting && !browsing()
  && (editActive() ? document.body.classList.contains('previewing') : !web.code);

// Follows what's open; called along with syncEditor.
function syncWeb(covered) {
  const on = webShown();
  document.body.classList.toggle('web', on);
  $('web-view').hidden = !on;
  $('btn-web').hidden = state.kind !== 'html' || editActive();
  $('btn-web').textContent = web.code ? 'Page' : 'Code';
  $('btn-web').title = (web.code ? 'Show the page' : 'Show the code') + ' (Ctrl+Shift+V)';
  showZoom();
  if (!on) {
    if (web.path) window.api.webClose();
    Object.assign(web, { path: null, visible: false, note: null, sites: [] });
    return;
  }
  if (web.path !== state.path) {
    Object.assign(web, { path: state.path, visible: false, note: null, sites: [], zoom: 1 });
    const path = web.path;
    placeWeb();
    window.api.webOpen(path).then(() => {
      if (path !== web.path) return;
      web.visible = false;
      syncEditor();
    }, (e) => toast(e.message, 5000));
    showWebBar();
    return;
  }
  placeWeb();
  if (web.visible !== !covered) window.api.webVisible((web.visible = !covered));
}

function placeWeb() {
  if ($('web-view').hidden) return;
  const { x, y, width, height } = $('web-slot').getBoundingClientRect();
  window.api.webBounds({ x, y, width, height });
}
new ResizeObserver(placeWeb).observe($('web-slot'));

function toggleCode() {
  if (state.kind !== 'html' || editActive()) return;
  closeFind();
  web.code = !web.code;
  localStorage.setItem('htmlAs', web.code ? 'code' : 'page');
  syncEditor();
}

const reloadWeb = () => web.path && window.api.webReload();

function zoomWeb(z) {
  web.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z * 10) / 10));
  window.api.webZoom(web.zoom);
  showZoom();
}

// Says what's missing: the internet, or anything at all.
function showWebBar() {
  const sites = web.sites.length;
  $('web-bar').hidden = !sites && !web.note;
  if ($('web-bar').hidden) return;
  $('web-allow').hidden = !sites;
  $('web-code').hidden = Boolean(sites) || editActive();
  $('web-says').textContent = sites ? `This page wants to load from the internet: ${web.sites.slice(0, 3).join(', ')}${sites > 3 ? ` and ${sites - 3} more` : ''}.`
    : web.note === 'gone' ? 'This page stopped working. F5 loads it again.'
    : 'This page is empty. It may be part of an app that needs its own server to run.';
}

window.api.onWebBlocked((path, sites) => { if (path === web.path) { web.sites = sites; showWebBar(); } });
window.api.onWebNote((path, note) => { if (path === web.path) { web.note = note; showWebBar(); } });
window.api.onWebFound((at, n) => {
  if (!findOpen() || !webShown()) return;
  const query = $('find-input').value;
  $('find-count').textContent = !query ? '' : n ? `${at} of ${n}` : 'No matches';
  $('find-bar').classList.toggle('none', Boolean(query) && !n);
});
window.api.onWebZoomed((step) => zoomWeb(web.zoom + step));
window.api.onWebLink((path) => openPath(path));
// A shortcut pressed while the page has the keyboard, which it keeps only for these.
const KEEPS = /^([-=+01]|F[35]|F11)$/;
window.api.onWebKey(async (key) => {
  if (!KEEPS.test(key.key)) await window.api.webBlur();
  document.body.dispatchEvent(new KeyboardEvent('keydown', { ...key, bubbles: true, cancelable: true }));
});

$('btn-web').onclick = toggleCode;
$('web-code').onclick = toggleCode;
$('web-allow').onclick = () => { web.sites = []; showWebBar(); window.api.webAllow(web.path); };
