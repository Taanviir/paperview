// Agents' comments on a file, and the reviews they ask for. How they show is up
// to remarks.js. They live in Paperview (src/agents/main.js), never in the file. What agents write shows as text only.

// The agents' marks, from Simple Icons (CC0) and Lobe Icons (MIT), whose owners they belong to. An
// agent without one gets its first letter.
const AGENT_MARKS = {
  claude: 'm4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z',
  codex: 'M8.086.457a6.105 6.105 0 013.046-.415c1.333.153 2.521.72 3.564 1.7a.117.117 0 00.107.029c1.408-.346 2.762-.224 4.061.366l.063.03.154.076c1.357.703 2.33 1.77 2.918 3.198.278.679.418 1.388.421 2.126a5.655 5.655 0 01-.18 1.631.167.167 0 00.04.155 5.982 5.982 0 011.578 2.891c.385 1.901-.01 3.615-1.183 5.14l-.182.22a6.063 6.063 0 01-2.934 1.851.162.162 0 00-.108.102c-.255.736-.511 1.364-.987 1.992-1.199 1.582-2.962 2.462-4.948 2.451-1.583-.008-2.986-.587-4.21-1.736a.145.145 0 00-.14-.032c-.518.167-1.04.191-1.604.185a5.924 5.924 0 01-2.595-.622 6.058 6.058 0 01-2.146-1.781c-.203-.269-.404-.522-.551-.821a7.74 7.74 0 01-.495-1.283 6.11 6.11 0 01-.017-3.064.166.166 0 00.008-.074.115.115 0 00-.037-.064 5.958 5.958 0 01-1.38-2.202 5.196 5.196 0 01-.333-1.589 6.915 6.915 0 01.188-2.132c.45-1.484 1.309-2.648 2.577-3.493.282-.188.55-.334.802-.438.286-.12.573-.22.861-.304a.129.129 0 00.087-.087A6.016 6.016 0 015.635 2.31C6.315 1.464 7.132.846 8.086.457zm-.804 7.85a.848.848 0 00-1.473.842l1.694 2.965-1.688 2.848a.849.849 0 001.46.864l1.94-3.272a.849.849 0 00.007-.854l-1.94-3.393zm5.446 6.24a.849.849 0 000 1.695h4.848a.849.849 0 000-1.696h-4.848z',
  gemini: 'M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z',
  cursor: 'M11.503.131 1.891 5.678a.84.84 0 0 0-.42.726v11.188c0 .3.162.575.42.724l9.609 5.55a1 1 0 0 0 .998 0l9.61-5.55a.84.84 0 0 0 .42-.724V6.404a.84.84 0 0 0-.42-.726L12.497.131a1.01 1.01 0 0 0-.996 0M2.657 6.338h18.55c.263 0 .43.287.297.515L12.23 22.918c-.062.107-.229.064-.229-.06V12.335a.59.59 0 0 0-.295-.51l-9.11-5.257c-.109-.063-.064-.23.061-.23',
  copilot: 'M23.922 16.997C23.061 18.492 18.063 22.02 12 22.02 5.937 22.02.939 18.492.078 16.997A.641.641 0 0 1 0 16.741v-2.869a.883.883 0 0 1 .053-.22c.372-.935 1.347-2.292 2.605-2.656.167-.429.414-1.055.644-1.517a10.098 10.098 0 0 1-.052-1.086c0-1.331.282-2.499 1.132-3.368.397-.406.89-.717 1.474-.952C7.255 2.937 9.248 1.98 11.978 1.98c2.731 0 4.767.957 6.166 2.093.584.235 1.077.546 1.474.952.85.869 1.132 2.037 1.132 3.368 0 .368-.014.733-.052 1.086.23.462.477 1.088.644 1.517 1.258.364 2.233 1.721 2.605 2.656a.841.841 0 0 1 .053.22v2.869a.641.641 0 0 1-.078.256Zm-11.75-5.992h-.344a4.359 4.359 0 0 1-.355.508c-.77.947-1.918 1.492-3.508 1.492-1.725 0-2.989-.359-3.782-1.259a2.137 2.137 0 0 1-.085-.104L4 11.746v6.585c1.435.779 4.514 2.179 8 2.179 3.486 0 6.565-1.4 8-2.179v-6.585l-.098-.104s-.033.045-.085.104c-.793.9-2.057 1.259-3.782 1.259-1.59 0-2.738-.545-3.508-1.492a4.359 4.359 0 0 1-.355-.508Zm2.328 3.25c.549 0 1 .451 1 1v2c0 .549-.451 1-1 1-.549 0-1-.451-1-1v-2c0-.549.451-1 1-1Zm-5 0c.549 0 1 .451 1 1v2c0 .549-.451 1-1 1-.549 0-1-.451-1-1v-2c0-.549.451-1 1-1Zm3.313-6.185c.136 1.057.403 1.913.878 2.497.442.544 1.134.938 2.344.938 1.573 0 2.292-.337 2.657-.751.384-.435.558-1.15.558-2.361 0-1.14-.243-1.847-.705-2.319-.477-.488-1.319-.862-2.824-1.025-1.487-.161-2.192.138-2.533.529-.269.307-.437.808-.438 1.578v.021c0 .265.021.562.063.893Zm-1.626 0c.042-.331.063-.628.063-.894v-.02c-.001-.77-.169-1.271-.438-1.578-.341-.391-1.046-.69-2.533-.529-1.505.163-2.347.537-2.824 1.025-.462.472-.705 1.179-.705 2.319 0 1.211.175 1.926.558 2.361.365.414 1.084.751 2.657.751 1.21 0 1.902-.394 2.344-.938.475-.584.742-1.44.878-2.497Z',
  opencode: 'M22 24H2V0h20zM17 4.8H7v14.4h10z',
  pi: 'M1 1h16.5v11H12v5.5H6.5V23H1V1zm5.5 5.5V12H12V6.5H6.5zM17.5 12H23v11h-5.5V12z',
};
const AGENT_COLORS = { claude: '#d97757', codex: '#5a6fff', gemini: '#3186ff', cursor: '#77777f', copilot: '#8534f3', opencode: '#77777f', pi: '#77777f' };
// What a mark is filled with, where that isn't its agent's colour.
const MARK_FILLS = { codex: 'linear-gradient(#b1a7ff 12%, #7a9dff 50%, #3941ff 92%)', cursor: 'var(--text)', opencode: 'var(--text)', pi: 'var(--text)' };
// Any other agent has a colour of its own, which stays the same.
const agentColor = (by) => (AGENT_COLORS[by.key] || `hsl(${[...by.name].reduce((n, c) => (n * 31 + c.codePointAt(0)) % 360, 7)} 55% 48%)`);

function agentMark(by) {
  const el = document.createElement('span'), mark = AGENT_MARKS[by.key];
  el.className = 'agent-mark' + (mark ? '' : ' letter');
  el.style.setProperty('--agent', agentColor(by));
  if (mark) {
    const shape = document.createElement('i');
    shape.style.background = MARK_FILLS[by.key] || agentColor(by);
    shape.style.mask = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill-rule="evenodd" d="${mark}"/></svg>`)}") center / contain no-repeat`;
    if (by.key === 'codex') el.style.background = 'radial-gradient(#fff 55%, transparent 56%)';  // its prompt is white, in the dark too
    el.append(shape);
  } else el.textContent = [...by.name][0].toUpperCase();
  return el;
}
// Text with its `code` set as code. Nothing else in it means anything.
function withCode(el, text) {
  el.append(...text.split(/`([^`\n]+)`/).map((part, i) => (i % 2 ? Object.assign(document.createElement('code'), { textContent: part }) : part)));
  return el;
}

// ---------- on the open file ----------

const commenting = { turn: 0 };
const notesView = () => (['file', 'changes'].includes(showing()) ? state.view?.notes : null);

// Draws the open file's comments again: it was opened, or they changed. Returns the ids of those
// whose place isn't in the file, or null if a newer drawing took over.
async function drawComments() {
  const turn = ++commenting.turn, path = state.path, stale = () => turn !== commenting.turn || path !== state.path;
  const all = (path && await window.api.commentsOf(path)) || [];
  if (stale()) return null;
  showCount(all.length);
  return drawRemarks(all, stale);
}

// The button that shows and hides the panel, with how many comments the open file has.
function showCount(n) {
  $('btn-notes').hidden = !n;
  $('btn-notes').lastElementChild.textContent = n;
}

// What an agent opened a file for: its comment, or a place in it.
async function goToShown({ show, place, comment }) {
  if (state.path !== show) return;
  const sheets = place?.sheet && state.view?.sheets;
  if (sheets) {
    const name = sheets.names.find((n) => n.toLowerCase() === place.sheet.toLowerCase());
    if (name) await pickSheet(name);
    await sheets.showNamed(place.sheet);  // drawn, also when it's the one that shows
  }
  await drawComments();
  if (comment) return openRemark(comment, true);
  if (!takesMarks() && !(place?.box && notesView())) return goToLine(show, place?.line || (place && state.view?.notes && findLines(place, state.view.notes)?.line));
  if (place) await showPlace(place);
}

function goToLine(path, line) {
  if (state.path !== path || !line) return;
  if (state.view?.code) state.view.code.go(line);
  else state.view?.notes?.go(line);
}

window.api.onAgentComments(drawComments);

// ---------- what agents ask ----------

const inTheMiddle = () => editActive() || notSaved() || ['presentation', 'comparison'].includes(showing()) || Boolean(document.querySelector('dialog[open]'));
const MAX_SELECTED = 20000;

window.api.onAgentAsks(async (id, what) => {
  const reply = (value) => window.api.agentAnswer(id, value);
  if (what.show) {
    if (what.ask || inTheMiddle()) {
      offerFile(what);
      return reply(false);
    }
    const was = state.path, folder = browsing() && cards.dir;
    const opened = await openAny(what.show);
    const broken = state.view?.broken;
    if (broken) {
      // Not worth what the user was looking at.
      was ? await openPath(was) : closeFile();
      if (folder) showFolder(folder, { focus: false });
    }
    if (opened === false || broken) return reply('failed');
    await goToShown(what);
    return reply(true);
  }
  if (what.check) {
    const lost = (await drawComments()) || [];
    return reply({ lost: lost.filter((id) => what.check.includes(id)) });
  }
  toast(`${what.by.name} looked at what you have open.`);
  if (!state.path || browsing()) return reply(browsing() ? { folder: { path: cards.dir } } : {});
  const seen = { path: state.path }, notes = notesView(), picked = getSelection();
  if (notes && state.view.code) {
    seen.from = state.view.code.line();
    seen.to = Math.min(notes.lines().length, seen.from + Math.floor(viewer.clientHeight / 20 / state.zoom));
  }
  if (takesMarks()) {
    const all = pages(), sheets = state.view?.sheets;
    if (all.length > 1) Object.assign(seen, { page: all.indexOf(visiblePage()) + 1, pages: all.length });
    if (sheets) seen.sheet = sheets.names[sheets.shown()];
  }
  const text = picked.rangeCount && docEl.contains(picked.anchorNode) ? picked.toString().trim() : '';
  if (text) seen.selected = { ...(notes ? notes.linesOf(picked.getRangeAt(0)) : takesMarks() ? pickedPlace() : {}), text: text.slice(0, MAX_SELECTED), cut: text.length > MAX_SELECTED };
  const cells = pickedCells();
  if (cells) seen.selected = { ...cells, text: cells.text.slice(0, MAX_SELECTED), cut: cells.text.length > MAX_SELECTED };
  reply(seen);
});

// ---------- the bar: a review, or a file an agent would like to show ----------

// now: { id, by, message, files, more } once the user looks at it. asked: the same, before that.
// With changes, [{ path, kind }], it's what agents changed while they worked, and asks nothing.
const review = { now: null, asked: null, repos: [], root: '', folded: new Set(), seen: new Set() };
const underReview = (path) => Boolean(review.now?.files.includes(path));

// The bar over the file is the one place that says what's being looked at: a comparison the user asked for, else
// a review, else a file an agent would like to show. Its × ends whichever it is.
new ResizeObserver(() => document.body.style.setProperty('--agent-bar', $('agent-bar').offsetHeight + 'px')).observe($('agent-bar'));

let barDrawn = '';
function drawBar(by, text, close, ...buttons) {
  $('agent-bar').hidden = false;
  $('bar-close').hidden = !close;
  $('bar-close').onclick = close;
  // Only made again when it would say or do something else: a button replaced under the pointer loses its click.
  const now = JSON.stringify([by, text, buttons.map(([label]) => label), state.path, (review.now || review.asked)?.id, offers[0]?.show]);
  if (now === barDrawn) return;
  barDrawn = now;
  $('bar-mark').replaceChildren(...(by ? [agentMark(by)] : []));
  $('bar-says').replaceChildren(...(by ? [Object.assign(document.createElement('b'), { textContent: by.name }), ' '] : []));
  withCode($('bar-says'), text);
  $('bar-says').title = text;
  $('bar-does').replaceChildren(...buttons.map(([label, run, look = '']) => Object.assign(document.createElement('button'), { type: 'button', textContent: label, className: look, onclick: run })));
}

const agentsWant = () => Boolean(review.now || review.asked || offers.length);
// An open comparison the user asked for, and what Git says changed, seen without a review.
const ownCompare = () => showing() === 'comparison' && !compare.before;
const gitDiff = () => !agentsWant() && (showing() === 'changes' || (showing() === 'comparison' && compare.before));
function drawTheBar() {
  const own = ownCompare(), version = own && compare.version !== undefined;
  $('compare-bar').hidden = !changesHere();
  $('history-tools').hidden = !version;
  sayChange();
  if (own) drawBar(null, version ? 'Compared with the version from' : `Compared with ${baseName(compare.path)}`, closeCompare);
  else if (agentsWant()) drawReview();
  else if (gitDiff()) isDeleted(state.path) ? drawBar(null, 'Deleted since the last commit') : drawBar(null, 'Changed since the last commit', $('btn-diff').onclick);
  else $('agent-bar').hidden = true;
}

// Files agents would like to show, one from each, in the order they asked. A review goes first.
let offers = [];
function offerFile({ show, by, ...what }) {
  offers = [...offers.filter((o) => o.by.name !== by.name), { show, by, ...what }];
  drawTheBar();
}
function drawOffer() {
  const [offer] = offers;
  const { show, by, ...what } = offer, done = () => { offers = offers.filter((o) => o !== offer); drawTheBar(); };
  drawBar(by, `would like to show you ${baseName(show)}.${offers.length > 1 ? ` (${offers.length - 1} more waiting)` : ''}`, done, ['Show', async () => {
    if (inTheMiddle()) return toast('Finish what you\'re doing first.', 4000);
    done();
    await openAny(show);
    goToShown({ show, ...what });
  }, 'primary']);
}

function drawReview() {
  const r = review.now || review.asked;
  if (!r) return drawOffer();
  const more = r.more ? ` (${r.more} more waiting)` : '';
  const close = () => answerReview('closed');
  if (r.changes) return drawBar(r.by, r.message + more, close, ...undoButtons(r));
  if (!review.now) {
    return drawBar(r.by, (r.message || 'would like a review.') + more, close, [r.files.length === 1 ? 'Review 1 file' : `Review ${r.files.length} files`, startReview, 'primary']);
  }
  drawBar(r.by, r.message + more, close, ['Send back', () => answerReview('back')], ['Looks good', () => answerReview('good'), 'primary']);
}

// For the open file, and for all of them.
function undoButtons({ changes: made }) {
  const all = made.filter((f) => !f.stuck), open = all.find((f) => f.path === state.path), done = all.every((f) => f.undone);
  const says = (undone) => (undone ? 'Redo' : 'Undo');
  if (all.length < 2) return all.map((f) => [says(f.undone), () => undoFiles([f])]);
  return [...(open ? [[says(open.undone), () => undoFiles([open])]] : []), [`${says(done)} all`, () => undoFiles(all.filter((f) => Boolean(f.undone) === done))]];
}
async function undoFiles(files) {
  if (editActive() || notSaved()) return toast('Finish what you\'re doing with this file first.', 4000);
  const r = review.now, results = await busy(window.api.reviewUndo(r.id, files.map((f) => f.path)));
  if (r !== review.now) return;
  for (const { path, undone } of results) r.changes.find((f) => f.path === path).undone = undone;
  markAll();
  renderList();
  drawTheBar();
  const wrong = results.find((x) => x.error), here = r.changes.find((f) => f.path === state.path);
  if (here && files.includes(here) && !results.find((x) => x.path === here.path).error) here.kind === (here.undone ? 'new' : 'deleted') ? closeFile() : await openPath(state.path, true);
  if (wrong) toast(wrong.error, 6000);
}

window.api.onAgentReview((r) => {
  if (r && r.id === (review.now || review.asked)?.id) Object.assign(review.now || review.asked, { more: r.more });
  else {
    const was = review.now;
    Object.assign(review, { now: null, asked: r, repos: [], seen: new Set() });
    if (was) endReviewing(was);
    if (r?.changes) return startReview();
  }
  drawTheBar();
});

// The number of files agents changed, which waits in the top bar until it's asked for.
window.api.onAgentChanged((n) => {
  const b = $('btn-changed');
  b.hidden = !n;
  b.lastElementChild.textContent = n;
  b.title = n === 1 ? 'Agents changed a file' : `Agents changed ${n} files`;
});
$('btn-changed').onclick = () => (inTheMiddle() && showing() !== 'comparison' ? toast('Finish what you\'re doing first.', 4000) : window.api.changedShow());

async function startReview() {
  if (!review.asked.changes && inTheMiddle() && showing() !== 'comparison') return toast('Finish what you\'re doing first, then start the review.');
  if (changes.root) await showChanges(false);
  const { files, changes: made } = review.asked;
  let root = trimSep(dirName(files[0]));
  // The folder they have in common, or '' for a drive and WSL, which have none.
  while (root && !files.every((f) => isInside(f, root))) root = root.includes('\\', 2) ? root.slice(0, root.lastIndexOf('\\')) : '';
  Object.assign(review, { now: review.asked, asked: null, root, folded: new Set(), seen: new Set() });
  if (made) markAll();
  else await followReview(files);
  if (!sidebarShown() && files.length > 1) setSidebar(true);
  renderList();
  drawTheBar();
  await openPath(files[0], state.path === files[0]);  // the one the agent named first
}
// Git is asked about the files' repositories, so what changed in them shows.
async function followReview(files) {
  const roots = await Promise.all([...new Set(files.map(dirName))].slice(0, 50).map((dir) => window.api.gitRoot(dir).catch(() => null)));
  review.repos = [...new Set(roots)].filter(Boolean);
  await Promise.all(review.repos.map((root) => askRepo(root, true)));
}

async function endReviewing(was) {
  const gone = isDeleted(state.path);
  markAll();
  renderList();
  if (!was.files.includes(state.path)) return;
  if (gone && !isDeleted(state.path)) closeFile();
  else if ((state.view?.changes || compare?.before) && !changesListed()) await openPath(state.path, true);
}
function answerReview(verdict) {
  const r = review.now || review.asked;
  window.api.reviewAnswer(r.id, verdict);
  if (verdict !== 'closed') toast(verdict === 'good' ? `${r.by.name} knows it looks good.` : `Sent back to ${r.by.name}.`);
}

// A file's row in a review: a tick once it's been looked at.
function reviewSign(path) {
  if (!underReview(path) || !review.seen.has(path)) return null;
  return Object.assign(document.createElement('span'), { className: 'review-sign', title: 'Looked at', innerHTML: icon('check') });
}
