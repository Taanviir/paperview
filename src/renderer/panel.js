// The panel on the right for agents: the files they'd like to show, and their comments on the open file in the
// order of the file. A click on one goes to its place. The marks on the file are remarks.js.

const panel = { el: $('panel'), open: false, shown: false };

// Shows what there should be. still: at once, as for keys.
function drawPanel(still = false) {
  if (remarks.pending && state.path) return;  // the next file's are on their way
  const { items, active } = remarks, notes = items.length > 0 && (takesMarks() || Boolean(notesView()));
  const shown = panel.open && (notes || shows.list.length > 0);
  if (shown) {
    shows.fresh = false;
    drawShows();
    $('panel-list').hidden = $('panel-notes').hidden = !notes;
    drawList();
    for (const row of $('panel-list').children) row.firstChild.setAttribute('aria-current', row.dataset.id === active);
  }
  if (shown !== panel.shown) slidePanel(shown, still);
  $('btn-notes').setAttribute('aria-pressed', shown);
  $('btn-notes').title = shown ? 'Hide what agents show and say' : 'What agents show and say';
  $('btn-notes').classList.toggle('fresh', shows.fresh);
}

let showsDrawn = '';
function drawShows() {
  const now = JSON.stringify([shows.list.map((s) => [s.id, [...s.looked]]), browsing() || state.path]);
  if (now === showsDrawn) return;
  showsDrawn = now;
  $('panel-shows').replaceChildren(...shows.list.map(showCard));
}

function drawList() {
  const list = $('panel-list'), { items } = remarks;
  // Only made again when it would say something else: a row replaced under the pointer loses its click.
  const says = JSON.stringify(items.map(({ id, text, lost }) => [id, text, lost]));
  if (list.dataset.says === says) return;
  list.dataset.says = says;
  const lightUp = (id, on) => { const item = remarks.items.find((i) => i.id === id); if (item) light(item, on); };
  list.replaceChildren(...items.map(({ id, by, text, lost, anchor }) => {
    const row = document.createElement('li'), go = document.createElement('button'), face = agentMark(by), body = document.createElement('span');
    row.className = 'comment';
    row.dataset.id = id;
    face.classList.add('face');
    body.append(Object.assign(document.createElement('b'), { textContent: by.name }), withCode(document.createElement('span'), text));
    if (lost && anchor) {
      const { words, cell, sheet, quote } = anchor;
      body.append(Object.assign(document.createElement('small'), { textContent: `Not found in the file: ${(words || cell || sheet || quote?.join(' ').trim() || '').slice(0, 120)}` }));
    }
    go.type = 'button';
    go.append(face, body);
    go.onclick = () => openRemark(id, true);
    const drop = Object.assign(document.createElement('button'), { type: 'button', className: 'icon', title: 'Remove', innerHTML: icon('trash'), onclick: () => window.api.commentRemove(id) });
    drop.setAttribute('aria-label', 'Remove this comment');
    row.append(go, drop);
    row.onpointerenter = () => lightUp(id, true);
    row.onpointerleave = () => lightUp(id, false);
    return row;
  }));
}

// The file gets its new width at once, and its page glides to where that puts it, as the panel
// comes in beside it. With too little room beside it, the panel lies over the file.
const PANEL = 300, ROOM = 420;
function slidePanel(shown, still) {
  const at = () => pages()[0]?.getBoundingClientRect().left, was = at(), { zoom } = state;
  panel.shown = shown;
  if (shown) { setInfo(false); if (picks.row !== null) readRow(null); }
  putSide(panel.el, shown, still);
  const moved = was - at();
  if (!still && moved && state.zoom === zoom && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    $('doc-size').animate([{ transform: `translateX(${moved}px)` }, { transform: 'none' }], { duration: shown ? 260 : 200, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });
  }
}
// One panel at a time, all in the same place.
function putSide(el, on, still) {
  el.inert = !on;
  el.classList.toggle('still', Boolean(still));
  el.classList.toggle('on', on);
  sizePanel();
  $('below').classList.toggle('side-on', Boolean(document.querySelector('.side-panel.on')));
  fitRoom();
}
const sizePanel = () => $('below').classList.toggle('side-over', $('below').clientWidth - PANEL < ROOM);
new ResizeObserver(sizePanel).observe($('below'));

function showPanel(open, still) {
  panel.open = open;
  if (!open) remarks.active = null;
  drawMarks();
  drawPanel(still);
}

$('panel-close').onclick = (e) => showPanel(false, !e.detail);  // a click by the keyboard has no count
$('btn-notes').onclick = (e) => showPanel(!panel.shown, !e.detail);
