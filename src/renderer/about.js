// Which version this is, updates to it, and what's new, in Settings.

const RELEASES = 'https://github.com/Taanviir/paperview/releases/latest';
let update = { state: 'unknown' };
const about = window.api.about();

const UPDATE_SAYS = {
  unknown: () => '',
  checking: () => 'Looking for a new version…',
  current: () => 'Up to date',
  downloading: (u) => `Getting version ${u.version}…${u.percent ? ` ${u.percent}%` : ''}`,
  ready: (u) => `Version ${u.version} is ready. Opens again where you were.`,
  installing: () => 'Closing to update. This can take a minute…',
  out: (u) => `Version ${u.version} is out`,
  failed: () => "Couldn't look. Is there an internet connection?",
};
let updating = false;  // agreed to, with what isn't saved
async function restart() {
  if ((notSaved() && !(await confirmDiscard()))) return;
  const was = update;
  showUpdate({ ...was, state: 'installing' });
  await new Promise((r) => setTimeout(r, 100));  // drawn before Windows' check of the installer holds everything up
  updating = true;
  updating = await window.api.installUpdate().catch((e) => console.error(e)) === true;
  if (!updating) showUpdate(was);  // unsaved edits to go back to
}

function showUpdate(u) {
  update = u;
  $('about-update').textContent = UPDATE_SAYS[u.state](u);
  const b = $('about-do');
  b.disabled = ['checking', 'downloading', 'installing'].includes(u.state);
  b.classList.toggle('primary', ['ready', 'out'].includes(u.state));
  b.textContent = { ready: 'Restart to update', installing: 'Updating…', out: 'Download page' }[u.state] || 'Check for updates';
  if (['ready', 'out'].includes(u.state)) offer(u.state === 'ready' ? 'Update ready' : 'New version out', `Paperview ${u.version}`);
}
$('about-do').onclick = () => (update.state === 'ready' ? restart() : update.state === 'out' ? window.open(RELEASES) : window.api.checkUpdate());

// The button in the top bar: something about this version or the next one is worth a look.
function offer(says, title, show = showSettings) {
  const b = $('btn-release');
  b.hidden = false;
  b.textContent = says;
  b.title = title;
  b.onclick = () => {
    if (update.state !== 'ready') b.hidden = true;
    show();
  };
}

const newsNow = about.then(({ version, news }) => news.find((n) => n.version === version));
about.then(({ version, installed }) => {
  $('about-version').textContent = 'Paperview ' + version;
  $('set-defaults').hidden = !installed;
});
async function showNews() {
  const { version, items } = await newsNow;
  $('news-name').textContent = `What's new in ${version}`;
  $('news-list').replaceChildren(...items.map((t) => Object.assign(document.createElement('li'), { textContent: t })));
  $('news-dialog').showModal();
}
newsNow.then((now) => ($('about-news').hidden = !now));
$('about-news').onclick = () => { $('settings-dialog').close(); showNews(); };
window.api.onUpdate(showUpdate);
window.api.updateState().then(showUpdate);

// The first start after an update says so, once.
about.then(({ version, news }) => {
  const before = localStorage.getItem('version');
  localStorage.setItem('version', version);
  if (before && before !== version && news.some((n) => n.version === version)) offer("What's new", `Paperview was updated to ${version}`, showNews);
});
$('about-log').onclick = () => window.api.showLog();
$('about-defaults').onclick = () => window.api.chooseDefaults();
