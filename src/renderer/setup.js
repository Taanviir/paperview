// The first start: which folders to pin, what opens with Paperview, the theme, and whether to look for
// updates. It covers the window until it's done, and doesn't come back. Whoever was through it before
// it asked about updates gets that question alone.

const setup = { steps: [], at: 0, folders: new Set(), done: null };

// Resolves once the user is through, or at once if this isn't the first start.
async function firstStart() {
  const known = localStorage.getItem('setUp');
  if (known && localStorage.getItem('askedUpdates')) return;
  const { installed } = await about;
  setup.steps = [...document.querySelectorAll('.setup-step')].filter((s) => !(onLinux && 'windows' in s.dataset) && (known ? s.dataset.step === 'updates' : installed || s.dataset.step !== 'files'));
  $('setup-updates-how').textContent = `It would ask GitHub for a new version every few hours, and ${installed ? 'install it when you close Paperview' : 'tell you when there is one'}. You can change this in Settings.`;
  $('setup-dots').hidden = Boolean(known);
  $('setup-dots').replaceChildren(...setup.steps.map(() => document.createElement('i')));
  $('setup').hidden = false;
  document.querySelector('.main').inert = true;
  showStep(0);
  await new Promise((r) => (setup.done = r));
}

function showStep(i) {
  setup.at = i;
  for (const s of document.querySelectorAll('.setup-step')) s.hidden = s !== setup.steps[i];
  [...$('setup-dots').children].forEach((d, n) => d.classList.toggle('on', n === i));
  $('setup-back').style.visibility = i ? '' : 'hidden';
  nextWaits();
  $('setup-next').textContent = i < setup.steps.length - 1 || localStorage.getItem('setUp') ? 'Continue' : 'Start using Paperview';
  ($('setup-next').disabled ? $('setup-updates').firstElementChild : $('setup-next')).focus();
}

// Updates are for the user to decide, so there's no going on without an answer.
const nextWaits = () => ($('setup-next').disabled = setup.steps[setup.at].dataset.step === 'updates' && ![...$('setup-updates').children].some(isChecked));

async function finishSetup() {
  const known = localStorage.getItem('setUp');
  localStorage.setItem('setUp', 'yes');
  localStorage.setItem('askedUpdates', 'yes');
  const list = known ? [] : await window.api.pinUsual([...setup.folders]);
  if (!known) {
    pins.list = list;
    drawPins();
  }
  $('setup').hidden = true;
  document.querySelector('.main').inert = false;
  // Straight into the first folder picked, so there's something to look at.
  if (list[0]) await openFolder(list[0]);
  setup.done();
}

$('setup-next').onclick = () => (setup.at < setup.steps.length - 1 ? showStep(setup.at + 1) : finishSetup());
$('setup-back').onclick = () => showStep(setup.at - 1);
$('setup-defaults').onclick = () => window.api.chooseDefaults();
$('setup-kinds').innerHTML = ['pdf', 'docx', 'pptx', 'sheet', 'image', 'media'].map((k) => icon(k)).join('');

for (const b of $('setup-folders').children) {
  b.querySelector('i').innerHTML = pinIcon(b.dataset.folder);
  b.onclick = () => {
    const on = !setup.folders.delete(b.dataset.folder);
    if (on) setup.folders.add(b.dataset.folder);
    b.setAttribute('aria-pressed', on);
  };
}
for (const b of $('setup-look').children) {
  b.setAttribute('aria-checked', b.dataset.theme === 'system');
  b.onclick = async () => {
    for (const other of $('setup-look').children) other.setAttribute('aria-checked', other === b);
    await window.api.setTheme(b.dataset.theme);
    showTheme(b.dataset.theme);
  };
}
for (const b of $('setup-updates').children) {
  b.onclick = async () => {
    const now = await window.api.updatesSwitch(b.dataset.updates === 'yes');
    for (const other of $('setup-updates').children) other.setAttribute('aria-checked', (other.dataset.updates === 'yes') === now);
    nextWaits();
  };
}
