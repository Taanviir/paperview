// Comments beside a file, by agents and by the user, and the reviews agents ask for. The comments
// live in Paperview (src/agents/main.js), never in the file. What agents write shows as text only.

// The agents' marks, from Simple Icons (CC0). An agent without one gets its first letter.
const AGENT_MARKS = {
  claude: 'm4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z',
  codex: 'M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z',
  gemini: 'M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81',
  cursor: 'M11.503.131 1.891 5.678a.84.84 0 0 0-.42.726v11.188c0 .3.162.575.42.724l9.609 5.55a1 1 0 0 0 .998 0l9.61-5.55a.84.84 0 0 0 .42-.724V6.404a.84.84 0 0 0-.42-.726L12.497.131a1.01 1.01 0 0 0-.996 0M2.657 6.338h18.55c.263 0 .43.287.297.515L12.23 22.918c-.062.107-.229.064-.229-.06V12.335a.59.59 0 0 0-.295-.51l-9.11-5.257c-.109-.063-.064-.23.061-.23',
  copilot: 'M23.922 16.997C23.061 18.492 18.063 22.02 12 22.02 5.937 22.02.939 18.492.078 16.997A.641.641 0 0 1 0 16.741v-2.869a.883.883 0 0 1 .053-.22c.372-.935 1.347-2.292 2.605-2.656.167-.429.414-1.055.644-1.517a10.098 10.098 0 0 1-.052-1.086c0-1.331.282-2.499 1.132-3.368.397-.406.89-.717 1.474-.952C7.255 2.937 9.248 1.98 11.978 1.98c2.731 0 4.767.957 6.166 2.093.584.235 1.077.546 1.474.952.85.869 1.132 2.037 1.132 3.368 0 .368-.014.733-.052 1.086.23.462.477 1.088.644 1.517 1.258.364 2.233 1.721 2.605 2.656a.841.841 0 0 1 .053.22v2.869a.641.641 0 0 1-.078.256Zm-11.75-5.992h-.344a4.359 4.359 0 0 1-.355.508c-.77.947-1.918 1.492-3.508 1.492-1.725 0-2.989-.359-3.782-1.259a2.137 2.137 0 0 1-.085-.104L4 11.746v6.585c1.435.779 4.514 2.179 8 2.179 3.486 0 6.565-1.4 8-2.179v-6.585l-.098-.104s-.033.045-.085.104c-.793.9-2.057 1.259-3.782 1.259-1.59 0-2.738-.545-3.508-1.492a4.359 4.359 0 0 1-.355-.508Zm2.328 3.25c.549 0 1 .451 1 1v2c0 .549-.451 1-1 1-.549 0-1-.451-1-1v-2c0-.549.451-1 1-1Zm-5 0c.549 0 1 .451 1 1v2c0 .549-.451 1-1 1-.549 0-1-.451-1-1v-2c0-.549.451-1 1-1Zm3.313-6.185c.136 1.057.403 1.913.878 2.497.442.544 1.134.938 2.344.938 1.573 0 2.292-.337 2.657-.751.384-.435.558-1.15.558-2.361 0-1.14-.243-1.847-.705-2.319-.477-.488-1.319-.862-2.824-1.025-1.487-.161-2.192.138-2.533.529-.269.307-.437.808-.438 1.578v.021c0 .265.021.562.063.893Zm-1.626 0c.042-.331.063-.628.063-.894v-.02c-.001-.77-.169-1.271-.438-1.578-.341-.391-1.046-.69-2.533-.529-1.505.163-2.347.537-2.824 1.025-.462.472-.705 1.179-.705 2.319 0 1.211.175 1.926.558 2.361.365.414 1.084.751 2.657.751 1.21 0 1.902-.394 2.344-.938.475-.584.742-1.44.878-2.497Z',
  opencode: 'M22 24H2V0h20zM17 4.8H7v14.4h10z',
};
const AGENT_COLORS = { claude: '#d97757', codex: '#10a37f', gemini: '#8e75b2', cursor: '#6b7280', copilot: '#6e40c9', opencode: '#64748b' };
// Any other agent has a colour of its own, which stays the same.
const agentColor = (by) => (!by ? '#8a8a94' : AGENT_COLORS[by.key] || `hsl(${[...by.name].reduce((n, c) => (n * 31 + c.codePointAt(0)) % 360, 7)} 55% 48%)`);

function agentMark(by) {
  const el = document.createElement('span');
  el.className = 'agent-mark';
  el.style.setProperty('--agent', agentColor(by));
  if (by && AGENT_MARKS[by.key]) el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${AGENT_MARKS[by.key]}"/></svg>`;
  else el.textContent = by ? [...by.name][0].toUpperCase() : '';
  if (!by) el.innerHTML = icon('person');
  return el;
}

// ---------- on the open file ----------

const commenting = { on: false, at: null, turn: 0, hidden: false };  // on: agents are switched on; at: the lines being commented on
const notesView = () => (['file', 'changes'].includes(showing()) ? state.view?.notes : null);

// Draws the open file's comments again: it was opened, or they changed.
async function drawComments() {
  const turn = ++commenting.turn, path = state.path, notes = notesView();
  const all = path ? await window.api.commentsOf(path) : [];
  if (turn !== commenting.turn) return null;
  showCount(all.length);
  const list = commenting.hidden ? [] : all;
  if (takesMarks()) {
    margin.count = list.length;
    if (!list.length && !margin.items.length) return [];
    return drawMargin(list, () => turn !== commenting.turn || path !== state.path);
  }
  if (!notes || (!list.length && !docEl.querySelector('.comments'))) return [];
  await notes.ready;  // the colours, which are put in block by block
  if (turn !== commenting.turn || notes !== notesView()) return null;
  const lines = notes.lines(), writing = docEl.querySelector('.comments.writing');
  const typed = writing?.querySelector('textarea').value, lost = [];
  keepingView(() => {
    notes.clear();
    for (const c of list) {
      let { anchor } = c;
      if (anchor && !anchor.line) {
        const text = lines.join('\n'), found = anchor.words && CommentPlace.findWords(text, anchor);
        if (anchor.words && !found) lost.push(c.id);
        anchor = found ? { line: text.slice(0, found[0]).split('\n').length, endLine: text.slice(0, found[1]).split('\n').length } : null;
      }
      // An agent gives a line. What stands there is kept from the first time it's shown.
      if (anchor && !anchor.quote) window.api.commentAnchor(c.id, (anchor = CommentPlace.anchorOf(lines, anchor.line, anchor.endLine)));
      const at = anchor && CommentPlace.placeOf(lines, anchor);
      const el = commentBox(c, anchor && !at ? anchor : null);
      at ? notes.put(at.line, at.endLine, el) : notes.top(el);
    }
  });
  if (writing && commenting.at) commentOn(commenting.at, typed);
  return lost;
}

// The button that hides the open file's comments, with how many it has.
function showCount(n) {
  const button = $('btn-notes');
  button.hidden = !n;
  button.lastElementChild.textContent = n;
  button.setAttribute('aria-pressed', !commenting.hidden);
  button.title = commenting.hidden ? 'Show comments' : 'Hide comments';
}
$('btn-notes').onclick = () => { commenting.hidden = !commenting.hidden; drawComments(); };

// Keeps what's in view where it is while something above it comes or goes.
function keepingView(work) {
  const top = viewer.getBoundingClientRect().top;
  const el = [...docEl.querySelectorAll('.text-block, .row')].find((b) => b.getBoundingClientRect().bottom > top + 1);
  const was = el?.getBoundingClientRect().top;
  work();
  if (el?.isConnected) viewer.scrollTop += el.getBoundingClientRect().top - was;
}

function commentShell(by, box) {
  const el = document.createElement('div');
  el.className = 'comments';
  el.style.setProperty('--agent', agentColor(by));
  el.append(box);
  return el;
}
// lost: the lines it was about, when they're no longer in the file.
function commentBox(c, lost) {
  const el = commentShell(c.by, commentCard(c, lost ? `Was on line ${lost.line}, which has changed since: ${lost.quote.join(' ').trim().slice(0, 120)}` : ''));
  el.dataset.id = c.id;
  return el;
}
function commentCard({ id, by, text }, small) {
  const box = document.createElement('div');
  box.className = 'comment';
  const body = document.createElement('div');
  body.className = 'comment-body';
  const name = Object.assign(document.createElement('b'), { textContent: by ? by.name : 'You' });
  body.append(name, Object.assign(document.createElement('p'), { textContent: text }));
  if (small) body.append(Object.assign(document.createElement('small'), { textContent: small }));
  const drop = Object.assign(document.createElement('button'), { type: 'button', className: 'icon', title: 'Remove', innerHTML: icon('close') });
  drop.setAttribute('aria-label', 'Remove this comment');
  drop.onclick = () => window.api.commentRemove(id);
  box.append(agentMark(by), body, drop);
  return box;
}
// The same, to write in. Enter sends it, Escape gives up.
function commentField(label, typed, send, cancel) {
  const box = document.createElement('div');
  box.className = 'comment';
  const field = Object.assign(document.createElement('textarea'), { rows: 1, value: typed, placeholder: label });
  field.setAttribute('aria-label', label);
  field.oninput = () => { field.style.height = 'auto'; field.style.height = field.scrollHeight + 'px'; };
  field.onkeydown = (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); return cancel(); }
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
    e.preventDefault();
    if (field.value.trim()) send(field.value);
  };
  box.append(agentMark(null), field);
  return { box, field };
}

// Opens the box to write in under some lines, or closes it.
function commentOn(at, typed = '') {
  docEl.querySelector('.comments.writing')?.remove();
  commenting.at = null;
  const notes = notesView();
  if (!at || !notes || !commenting.on) return;
  commenting.at = at;
  const path = state.path;
  const { box, field } = commentField(at.endLine > at.line ? `Comment on lines ${at.line} to ${at.endLine}` : `Comment on line ${at.line}`, typed, async (text) => {
    const anchor = CommentPlace.anchorOf(notes.lines(), at.line, at.endLine);
    commentOn(null);
    await window.api.commentAdd(path, anchor, text);
    viewer.focus();
  }, () => { commentOn(null); viewer.focus(); });
  const el = commentShell(null, box);
  el.classList.add('writing');
  notes.put(at.line, at.endLine, el);
  field.oninput();
  field.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'nearest' });
}

// Ctrl+Shift+M: on the lines or words selected, or on a part of the page to draw a box over.
function commentHere() {
  if (!commenting.on) return showAgents();
  if (takesMarks()) {
    commenting.hidden = false;
    const anchor = pickedAnchor();
    if (!anchor && state.kind === 'sheet') return toast('Select something in a cell to comment on first.');
    getSelection().removeAllRanges();
    return anchor ? writeCard(anchor) : pickArea();
  }
  const notes = notesView(), picked = getSelection();
  if (!notes) return toast('This file doesn\'t take comments.');
  const at = picked.rangeCount && docEl.contains(picked.anchorNode) && notes.linesOf(picked.getRangeAt(0));
  if (!at) return toast('Select the lines to comment on first.');
  picked.removeAllRanges();
  commentOn(at);
}

// What an agent opened a file for: its comment, or a place in it.
async function goToShown({ show, place, comment }) {
  if (state.path !== show) return;
  if (comment) commenting.hidden = false;
  if (place?.sheet && state.view?.sheets) await state.view.sheets.showNamed(place.sheet);
  await drawComments();
  if (!takesMarks()) return goToLine(show, place?.line || state.view?.notes && lineOf(place));
  if (comment) openCard(comment, true);
  else if (place) await showPlace(place);
}
// The line some words are on, in a file that shows by lines.
function lineOf(place) {
  if (!place?.words) return 0;
  const text = state.view.notes.lines().join('\n'), at = CommentPlace.findWords(text, place);
  return at ? text.slice(0, at[0]).split('\n').length : 0;
}

function goToLine(path, line) {
  if (state.path !== path || !line) return;
  if (state.view?.code) state.view.code.go(line);
  else state.view?.notes?.go(line);
}

window.api.onAgentComments(async () => { await drawComments(); countReview(); });

// ---------- what agents ask ----------

const inTheMiddle = () => editActive() || state.stamps.length > 0 || ['presentation', 'comparison'].includes(showing()) || Boolean(document.querySelector('dialog[open]')) || Boolean(document.querySelector('.writing textarea')?.value);
const MAX_SELECTED = 20000;
const whereOf = (anchor) => { const { page, cell, sheet } = anchor || {}; return { page, cell, sheet }; };

window.api.onAgentAsks(async (id, what) => {
  const reply = (value) => window.api.agentAnswer(id, value);
  if (what.show) {
    if (inTheMiddle()) {
      offerFile(what);
      return reply(false);
    }
    await openAny(what.show);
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
  if (state.view?.code) {
    seen.from = state.view.code.line();
    seen.to = Math.min(notes.lines().length, seen.from + Math.floor(viewer.clientHeight / 20 / state.zoom));
  }
  if (takesMarks()) {
    const all = pages(), sheets = state.view?.sheets;
    if (all.length > 1) Object.assign(seen, { page: all.indexOf(visiblePage()) + 1, pages: all.length });
    if (sheets) seen.sheet = sheets.names[sheets.shown()];
  }
  const text = picked.rangeCount && docEl.contains(picked.anchorNode) ? picked.toString().trim() : '';
  if (text) seen.selected = { ...(notes ? notes.linesOf(picked.getRangeAt(0)) : whereOf(takesMarks() && pickedAnchor())), text: text.slice(0, MAX_SELECTED), cut: text.length > MAX_SELECTED };
  reply(seen);
});

// ---------- the bar: a review, or a file an agent would like to show ----------

// now: { id, by, message, files, more } once the user looks at it. asked: the same, before that.
const review = { now: null, asked: null, repos: [], root: '', folded: new Set(), seen: new Set(), counts: new Map() };
const underReview = (path) => Boolean(review.now?.files.includes(path));

function drawBar(by, text, ...buttons) {
  const bar = $('agent-bar');
  bar.hidden = !by;
  if (!by) return;
  bar.style.setProperty('--agent', agentColor(by));
  const says = document.createElement('p');
  says.append(Object.assign(document.createElement('b'), { textContent: by.name }), ' ' + text);
  says.title = text;
  bar.replaceChildren(agentMark(by), says, ...buttons.map(([label, run, look = '']) => Object.assign(document.createElement('button'), { type: 'button', textContent: label, className: look, onclick: run })));
}

function offerFile({ show, by, ...what }) {
  drawBar(by, `would like to show you ${baseName(show)}.`, ['Show', async () => { drawReview(); await openAny(show); goToShown({ show, ...what }); }, 'primary'], ['Not now', () => drawReview()]);
}

function drawReview() {
  const r = review.now || review.asked;
  if (!r) return drawBar(null);
  const more = r.more ? ` (${r.more} more waiting)` : '';
  if (!review.now) {
    return drawBar(r.by, (r.message || 'would like a review.') + more, [r.files.length === 1 ? 'Review 1 file' : `Review ${r.files.length} files`, startReview, 'primary'], ['Not now', () => answerReview('closed')]);
  }
  const n = [...review.counts.values()].reduce((a, b) => a + b, 0);
  drawBar(r.by, r.message + more, [n ? `Send back · ${n}` : 'Send back', () => (n ? answerReview('back') : toast(takesMarks() ? 'Select what should change, and press Comment.' : 'Click a line\'s number to write what should change.', 4000)), n ? 'primary' : ''], ['Looks good', () => answerReview('good'), n ? '' : 'primary'], ['Close', () => answerReview('closed')]);
}

window.api.onAgentReview(async (r) => {
  if (r && r.id === (review.now || review.asked)?.id) Object.assign(review.now || review.asked, { more: r.more });
  else {
    const was = review.now;
    Object.assign(review, { now: null, asked: r, repos: [], seen: new Set(), counts: new Map() });
    if (was) endReviewing(was);
  }
  drawReview();
});

async function startReview() {
  if (inTheMiddle() && !['comparison'].includes(showing())) return toast('Finish what you\'re doing first, then start the review.');
  if (changes.root) await showChanges(false);
  const { files } = review.asked;
  let root = trimSep(dirName(files[0]));
  // The folder they have in common, or '' for a drive and WSL, which have none.
  while (root && !files.every((f) => isInside(f, root))) root = root.includes('\\', 2) ? root.slice(0, root.lastIndexOf('\\')) : '';
  Object.assign(review, { now: review.asked, asked: null, root, folded: new Set() });
  await followReview(files);
  if (!sidebarShown() && files.length > 1) setSidebar(true);
  renderList();
  drawReview();
  await openPath(files[0], state.path === files[0]);  // the one the agent named first
}
// Git is asked about the files' repositories, so what changed in them shows.
async function followReview(files) {
  const roots = await Promise.all([...new Set(files.map(dirName))].slice(0, 50).map((dir) => window.api.gitRoot(dir).catch(() => null)));
  review.repos = [...new Set(roots)].filter(Boolean);
  await Promise.all(review.repos.map((root) => askRepo(root, true)));
}

async function endReviewing(was) {
  renderList();
  if (was.files.includes(state.path) && state.view?.changes && !changesListed()) await openPath(state.path, true);
}
function answerReview(verdict) {
  const r = review.now || review.asked;
  commentOn(null);
  window.api.reviewAnswer(r.id, verdict);
  if (verdict !== 'closed') toast(verdict === 'good' ? `${r.by.name} knows it looks good.` : `Sent back to ${r.by.name}.`);
}

async function countReview() {
  if (!review.now) return;
  review.counts = new Map();
  for (const p of await window.api.reviewCounts()) review.counts.set(p, (review.counts.get(p) || 0) + 1);
  drawReview();
  drawRows(true);
}

// A file's row in a review: how many comments it has, or a tick once it's been looked at.
function reviewSign(path) {
  if (!underReview(path)) return null;
  if (path === state.path) review.seen.add(path);
  const n = review.counts.get(path);
  if (!n && !review.seen.has(path)) return null;
  const el = document.createElement('span');
  el.className = 'review-sign';
  if (n) el.textContent = n;
  else el.innerHTML = icon('check');
  el.title = n ? (n === 1 ? '1 comment' : `${n} comments`) : 'Looked at';
  return el;
}

// ---------- the switch ----------

async function showAgents() {
  const { on, command } = await window.api.agentsState();
  commenting.on = on;
  $('agents-on').setAttribute('aria-checked', on);
  $('agents-how').hidden = !on;
  $('agents-command').textContent = command;
  if (!$('agents-dialog').open) $('agents-dialog').showModal();
}
$('btn-agents').onclick = showAgents;
$('agents-on').onclick = async () => { await window.api.agentsSwitch($('agents-on').getAttribute('aria-checked') !== 'true'); showAgents(); };
$('agents-copy').onclick = async () => { await window.api.agentsCopy(); toast('Copied. Paste it in a WSL terminal.'); };
$('btn-comment').onclick = commentHere;
window.api.agentsState().then(({ on }) => (commenting.on = on));
