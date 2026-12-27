// The Settings window: the theme, and what's off until it's switched on. What just happened is
// said at the bottom, where nothing moves for it.

const says = (text) => ($('settings-note').textContent = text);
const isChecked = (el) => el.getAttribute('aria-checked') === 'true';

function showTheme(now) {
  for (const b of $('set-theme').children) b.setAttribute('aria-checked', b.dataset.theme === now);
}
for (const b of $('set-theme').children) b.onclick = async () => { await window.api.setTheme(b.dataset.theme); showTheme(b.dataset.theme); };
$('set-theme').onkeydown = (e) => {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const all = [...$('set-theme').children], next = all[(all.findIndex(isChecked) + step + all.length) % all.length];
  next.focus();
  next.click();
};

// A switch: turn(on) does it, and resolves with whether it's on now.
function wire(el, turn) {
  el.onclick = async () => {
    if (el.getAttribute('aria-busy') === 'true') return;
    const was = isChecked(el);
    says('');
    el.setAttribute('aria-checked', !was);
    el.setAttribute('aria-busy', true);
    try { el.setAttribute('aria-checked', await turn(!was)); } catch (e) {
      el.setAttribute('aria-checked', was);
      says(plainError(e));
    } finally { el.removeAttribute('aria-busy'); }
  };
}

wire($('set-updates'), (on) => window.api.updatesSwitch(on));
$('settings-privacy').onclick = () => window.open('https://taanviir.github.io/paperview/privacy.html');

wire($('set-look'), async (on) => {
  const now = await window.api.lookSwitch(on);
  if (now) says('Press Space on a file in File Explorer.');
  return now;
});

let historyOn = false;
function knowHistory(on) {
  historyOn = Boolean(on);
  updateTools();
  return historyOn;
}
wire($('set-history'), async (on) => {
  if (knowHistory(await window.api.historySwitch(on)) && on) says('Paperview keeps earlier versions from now on.');
  return historyOn;
});
window.api.historyState().then(knowHistory);

const inWords = new Intl.ListFormat('en');
const AGENT_NAMES = { claude: 'Claude Code', codex: 'Codex', pi: 'Pi' };
function drawAgents({ on, places, may }) {
  $('set-agents').setAttribute('aria-checked', on);
  $('agents-may').hidden = !on;
  for (const el of $('agents-may').querySelectorAll('.switch')) el.setAttribute('aria-checked', may[el.dataset.may]);
  $('agents-where').replaceChildren(...!on ? [] : Object.keys(AGENT_NAMES).filter((agent) => places.some((p) => p.agent === agent)).map((agent) => {
    const mark = agentMark({ key: agent, name: AGENT_NAMES[agent] });
    mark.title = `${AGENT_NAMES[agent]} ${inWords.format(places.filter((p) => p.agent === agent).map((p) => p.where))}`;
    return mark;
  }));
}
wire($('set-agents'), async (on) => {
  if (on) says('Connecting…');
  const state = await window.api.agentsSwitch(on), codex = state.places.some((p) => p.agent === 'codex');
  drawAgents(state);
  says(!on ? '' : !state.places.length ? 'Claude Code, Codex and Pi aren\'t on this PC yet.' : `Restart the sessions you have open.${codex ? ' Codex will ask you to trust Paperview\'s hooks.' : ''}`);
  return state.on;
});

for (const el of $('agents-may').querySelectorAll('.switch')) wire(el, async (on) => (await window.api.agentsAllow(el.dataset.may, on))[el.dataset.may]);

async function showSettings() {
  const [now, updates, look, history, agents] = await Promise.all([window.api.getTheme(), window.api.updatesByItself(), window.api.lookState(), window.api.historyState(), window.api.agentsState()]);
  showTheme(now);
  $('set-updates').setAttribute('aria-checked', updates);
  $('set-look').setAttribute('aria-checked', look);
  $('set-history').setAttribute('aria-checked', knowHistory(history));
  drawAgents(agents);
  $('about-log').hidden = !(await window.api.hasLog());
  says('');
  $('settings-dialog').showModal();
}
$('btn-settings').onclick = $('btn-settings-empty').onclick = showSettings;

// ---------- keyboard shortcuts ----------

// The ones that work with what's open, and all of them for who asks.
function worksNow() {
  const at = showing(), can = CAN[state.kind] || {}, now = new Set();
  if (at === 'nothing') return now;
  if (at === 'folder') return now.add('folder');
  now.add('file');
  now.add(state.kind);
  const add = (name, on) => on && now.add(name);
  add('find', !['media', 'image'].includes(state.kind));
  add('pages', pages().length > 1);
  add('zoom', state.kind !== 'media');
  add('code', state.view?.code);
  add('sign', can.sign);
  add('present', can.sign);
  add('print', can.print);
  add('aloud', canRead());
  add('edit', canEdit());
  add('compare', !['media', 'archive'].includes(state.kind));
  add('changes', changesHere());
  add('paging', at === 'pages');
  return now;
}
let allKeys = false;
function drawKeys() {
  const now = worksNow();
  for (const section of $('keys-groups').children) {
    const rows = [...section.querySelectorAll('dl > div')];
    for (const row of rows) row.hidden = !allKeys && Boolean(row.dataset.when) && !row.dataset.when.split(' ').some((w) => now.has(w));
    section.hidden = rows.every((row) => row.hidden);
  }
  $('keys-all').textContent = allKeys ? 'Only for what\'s open' : 'Show all';
}
function showKeys() {
  allKeys = false;
  drawKeys();
  $('keys-dialog').showModal();
}
$('keys-all').onclick = () => { allKeys = !allKeys; drawKeys(); };
