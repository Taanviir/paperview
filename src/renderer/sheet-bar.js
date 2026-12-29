// The sheets of the open workbook, in a bar under it that stays while it scrolls. Beside another
// workbook there's one bar for both: they show the same sheet, and those that differ have a dot.

const sheetBooks = () => (compare ? compare.books : state.view?.sheets && [state.view.sheets]) || [];

function drawSheetBar() {
  const books = sheetBooks(), names = [...new Set(books.flatMap((b) => b.names))], bar = $('sheet-bar'), tabs = $('sheet-tabs');
  const on = names.length > 0 && !browsing();
  document.body.classList.toggle('with-sheets', on);
  bar.hidden = !on;
  if (books[0] !== drawSheetBar.of || compare !== drawSheetBar.beside) {
    Object.assign(drawSheetBar, { of: books[0], beside: compare });
    freshPicks();
  }
  if (!on || names.length < 2) return tabs.replaceChildren();
  const now = books.map((b) => b.names[b.shown()]).find(Boolean), had = tabs.querySelector('[aria-selected="true"]')?.textContent;
  if ([...tabs.children].map((t) => t.textContent).join('\n') !== names.join('\n')) {
    tabs.replaceChildren(...names.map((name) => Object.assign(document.createElement('button'), { type: 'button', role: 'tab', textContent: name, onclick: () => pickSheet(name) })));
  }
  for (const tab of tabs.children) {
    const here = tab.textContent === now;
    tab.setAttribute('aria-selected', here);
    tab.tabIndex = here ? 0 : -1;
    tab.classList.toggle('changed', Boolean(compare?.changed?.has(tab.textContent)));
    const hides = books.some((b) => b.hidden[b.names.indexOf(tab.textContent)]);
    tab.classList.toggle('hid', hides);
    tab.title = tab.textContent + (hides ? ' (hidden in this file)' : '');
    if (here && had !== now) tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

// Shows a sheet, where it was last looked at.
async function pickSheet(name) {
  const books = sheetBooks(), { view } = state, was = compare;
  const before = books.map((b) => b.names[b.shown()]).find(Boolean);
  if (!books.length || name === before) return;
  const kept = (books[0].kept ||= new Map());
  if (!books[0].moving) kept.set(before, [viewer.scrollTop, viewer.scrollLeft]);
  books[0].moving = true;  // until it's back where it was, how far down it is says nothing
  forgetPicks();
  await Promise.all(books.map((b) => b.show(b.names.indexOf(name))));
  await sheetDrawn();
  if (view !== state.view || was !== compare || !books.some((b) => b.names[b.shown()] === name)) return;
  [viewer.scrollTop, viewer.scrollLeft] = kept.get(name) || [0, 0];
  books[0].moving = false;
  freshPicks();
  if (findOpen()) await runFind();
  compare ? compare.mark() : drawComments();
}
// Rows out of view get their height only once they've been drawn, so the sheet is measured after that.
async function sheetDrawn() {
  for (let n = 0; n < 2; n++) await new Promise((r) => requestAnimationFrame(r));
  sizeToScale();
}
function stepSheet(by) {
  const all = [...$('sheet-tabs').children], next = all[all.findIndex((t) => t.getAttribute('aria-selected') === 'true') + by];
  if (next) pickSheet(next.textContent);
}

$('sheet-tabs').onkeydown = (e) => {
  const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (!by || e.ctrlKey || e.altKey) return;
  e.preventDefault();  // else they go to the next file
  const next = by < 0 ? document.activeElement.previousElementSibling : document.activeElement.nextElementSibling;
  if (!next) return;
  next.focus();
  next.click();
};
// A mouse has one wheel, and the tabs go sideways.
$('sheet-tabs').addEventListener('wheel', (e) => { if (!e.ctrlKey && !e.deltaX) $('sheet-tabs').scrollLeft += e.deltaY; }, { passive: true });
