// What isn't saved yet of the open file, apart from text in the editor: what was put on a page, filled in, or done to
// a PDF's pages. A copy is kept as it changes (src/kept.js), and put back after a crash.

// path: the file there's a copy of. what: what's in it, without pictures. at: when it was written.
// left: the files with a copy when Paperview started. later: whether the one that was open may be what stopped
// the page, so it's only opened when asked for.
const keeper = { path: null, what: '', at: 0, base: null, left: new Set(), later: false };

// What a file is known by, so that one that changed meanwhile can be told.
function printOf(data) {
  if (keeper.base?.data !== data) {
    keeper.base = { data, print: crypto.subtle.digest('SHA-256', data).then((d) => [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('')) };
  }
  return keeper.base.print;
}

// The items as text can hold them: pages by their number, pictures by their place in a list, fonts by their name.
function itemsNow(pictures) {
  const all = pages(), items = [];
  for (const s of state.stamps) {
    const { page, replaces, own, before, png, ...item } = dataOf(s);
    if (s.textEl?.isContentEditable) item.text = s.textEl.innerText.replace(/\n$/, '');
    if (s.kind === 'text' && !item.text.trim() && !replaces) continue;
    item.page = all.indexOf(page);
    if (replaces) item.replaces = { page: all.indexOf(replaces.page), rects: replaces.rects };
    if (own) item.own = { font: own.font, like: own.like, bold: own.bold, italic: own.italic, name: own.name };
    if (png) {
      if (!pictures.includes(png)) pictures.push(png);
      item.png = pictures.indexOf(png);
    }
    items.push(item);
  }
  return items;
}

async function keepChanges() {
  const { path, data } = state;
  // What came out of a zip or an email is gone after a crash, and there'd be nothing to put it back on.
  if (!path || !data || !notSaved() || cameFrom.has(path)) return forgetKept();
  const pictures = [], { files, pages: from, order, turns } = pageTools;
  const now = pagesChanged() ? { files: files.slice(1).map((f) => ({ path: f.path, count: f.count })), from, order, turns }
    : { items: itemsNow(pictures), fields: fieldsChanged() ? state.view.form.filled() : null };
  const what = JSON.stringify([now, state.rotation, pictures.map((p) => p.length)]);
  if (keeper.path === path && keeper.what === what) return;
  // Large pictures aren't written again at every letter.
  if (keeper.path === path && pictures.reduce((n, p) => n + p.length, 0) > 2e6 && performance.now() - keeper.at < 5000) return;
  Object.assign(keeper, { path, what, at: performance.now() });
  const base = await printOf(data);
  if (keeper.path === path && keeper.what === what) await window.api.itemsKeep(path, JSON.stringify({ ...now, pictures, rotation: state.rotation, base }));
}
// Saved, let go or undone.
function forgetKept() {
  const { path } = keeper;
  if (!path) return;
  Object.assign(keeper, { path: null, what: '' });
  window.api.itemsDrop(path);
}
if (!window.api.looking) setInterval(() => keepChanges().catch(console.error), 1000);

// Once a file is open: what a crash left of it goes back in, still unsaved.
async function putBackKept(path) {
  keeper.left.delete(path);
  const left = await window.api.itemsRead(path);
  if (!left || state.path !== path || notSaved()) return;
  const name = `"${baseName(path)}"`;
  try {
    const was = JSON.parse(left);
    if (was.rotation !== state.rotation) await openPath(path, true, was.rotation);
    const { data } = state, same = was.base === await printOf(data);
    if (was.order) await putBackPages(was);
    else {
      if (was.fields) { await state.view.form.ready; state.view.form.putBack(new Map(was.fields)); }
      await putBackItems(was.items, was.pictures);
    }
    if (state.data !== data) return;
    keeper.path = path;
    await keepChanges();
    if (notSaved()) toast(`Paperview closed without saving. Your changes to ${name} are back. ${same ? 'Save keeps them.' : 'The file is another one since, so check that they\'re in the right place.'}`, 9000);
  } catch (e) {
    console.warn(e);
    if (state.path === path) toast(`Your unsaved changes to ${name} couldn't be put back${e.missing ? `: "${e.missing}" is no longer there, or has changed` : ''}.`, 9000);
  }
}

async function putBackItems(items, pictures) {
  const all = pages(), { data } = state, ready = [];
  for (const { page, replaces, own, png, ...item } of items) {
    if (!all[page]) continue;
    if (png !== undefined) item.png = pictures[png];
    if (replaces) item.replaces = { page: all[replaces.page] || all[page], rects: replaces.rects };
    if (own) item.own = await ownAgain((item.replaces?.page || all[page]).pdfView, own);
    ready.push([item, all[page]]);
  }
  if (state.data !== data || !ready.length) return;
  changeItems(() => {
    for (const [item, page] of ready) addStamp(item, page, { x: item.x, y: item.y });
    select(null);
  });
}

async function putBackPages({ files, from, order, turns }) {
  await openPages();
  for (const { path, count } of files) {
    const added = await addFiles([path]);
    if (added?.length !== count) throw Object.assign(new Error('An added PDF is missing.'), { missing: baseName(path) });
  }
  if (JSON.stringify(pageTools.pages) !== JSON.stringify(from)) throw new Error('The pages are others now.');
  changePages({ order, turns, picked: new Set() }, order[0]);
}

// After a crash, the file with changes opens again, if it isn't open by now.
async function reopenKept() {
  const [left] = keeper.left;
  if (left && !keeper.later && left !== state.path && !notSaved()) await openAndList(left);
}
