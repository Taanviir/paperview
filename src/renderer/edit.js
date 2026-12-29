// Editing text, code and Markdown (Ctrl+E). The editor is a page of its own (src/editor)
// that the main process lays over #editor-slot; this side says which file it shows, and
// draws the live preview beside a Markdown file.

const edit = {
  files: new Map(),  // path -> { dirty }, for each file with an editor open
  shown: null,       // the one the editor shows now
  focus: false,      // whether the keyboard belongs to the editor when it shows
  urls: [],          // the preview's pictures
  preview: 0,
};

const canEdit = () => ['text', 'html', 'other'].includes(state.kind) && !docEl.querySelector('.pv-cannot') && !isDeleted(state.path) && !cameFrom.has(state.path);
const previewable = () => ['md', 'markdown', 'html', 'htm'].includes(extOf(state.path));

const unsaved = (path) => Boolean(edit.files.get(path)?.dirty);

// A dot beside each file with unsaved edits, in the file list and at the end of the path.
function markUnsaved() {
  for (const li of drawn.values()) li.classList.toggle('unsaved', unsaved(li.dataset.drag));
  drawPath();
}

// Closes the open file (Ctrl+W), asking about anything unsaved.
async function closeOpenFile() {
  if (state.path && (await endEditing(state.path))) closeFile();
}

async function startEditing() {
  const path = state.path;
  if (!path || edit.files.has(path)) return;
  if (!canEdit()) return toast('Text, code and Markdown files can be edited.');
  endPresent();
  endCompare();
  closeFind();
  const { problem, dirty } = await busy(window.api.editOpen(path, state.view?.code?.line()));
  if (problem) return toast(problem, 6000);
  edit.files.set(path, { dirty });
  if (dirty) markUnsaved();  // edits a crash left behind
  if (path !== state.path) return void endEditing(path);  // another file is open by now
  edit.focus = true;
  syncEditor();
}

// The editor stopped, and what it held with it, except for the copies of unsaved edits.
window.api.onEditLost(async () => {
  const path = editActive() && state.path;
  edit.files.clear();
  syncEditor();
  markUnsaved();
  await recoverEdits();
  if (path && path === state.path && !edit.files.has(path)) openPath(path, true);
});

// After a crash: the files with unsaved edits open again, with the edits. said: what there is
// to say already, which one message has to hold as well.
async function recoverEdits(said = '') {
  const back = [], stuck = [];
  for (const path of await window.api.editUnsaved()) {
    const { problem, dirty } = await window.api.editOpen(path);
    if (problem) { stuck.push(await window.api.editLeft(path)); continue; }
    if (!edit.files.has(path)) edit.files.set(path, { dirty });
    back.push(path);
  }
  const wrong = stuck.filter(Boolean).join(' ');
  if (!back.length) return void ((said && !notSaved()) || wrong ? toast(`${said} ${wrong}`.trim(), 7000) : null);
  if (state.path === back[0]) syncEditor();
  else if (!notSaved()) await openAndList(back[0]);
  markUnsaved();
  toast(`${said || 'Paperview closed without saving.'} Your changes to ${back.length === 1 ? `"${baseName(back[0])}"` : `${back.length} files`} are back. Press Ctrl+S to keep them.${back.length > 1 ? ' Ctrl+P lists the others.' : ''} ${wrong}`.trim(), 9000);
}

// Back to reading. Asks about unsaved changes; false if the user goes on editing.
async function endEditing(path) {
  if (!edit.files.has(path)) return true;
  if (!(await window.api.editClose(path))) {
    syncEditor();
    return false;
  }
  edit.files.delete(path);
  window.api.webText(path, null);
  markUnsaved();
  return true;
}

async function toggleEdit() {
  if (!edit.files.has(state.path)) return startEditing();
  const path = state.path;
  if (!(await endEditing(path)) || state.path !== path) return;
  await openPath(path, true);
  viewer.focus();
}

// Shows, hides or moves the editor to match what's open. It lies over everything in this
// page, so it steps aside while a dialog or menu is up.
function syncEditor() {
  const on = editActive();
  const covered = document.querySelector('dialog[open], .menu:not([hidden])');
  document.body.classList.toggle('previewing', on && previewable() && $('work').clientWidth >= 720);
  $('editor-slot').hidden = !on;
  $('btn-edit').firstElementChild.innerHTML = icon(on ? 'check' : 'edit');
  $('btn-edit').lastElementChild.textContent = on ? 'Done' : 'Edit';
  $('btn-edit').title = on ? 'Back to reading (Ctrl+E)' : state.kind === 'pdf' ? 'Change its text, or add to it (Ctrl+E)' : 'Edit this file (Ctrl+E)';
  updateTools();
  placeEditor();
  syncWeb(Boolean(covered));
  const want = on && !covered ? state.path : null;
  if (want === edit.shown) return;
  const covering = on && covered && edit.shown;
  edit.shown = want;
  if (covering) {
    return void standIn($('editor-slot'), window.api.editStill()).then(() => edit.shown || window.api.editShow(null));
  }
  window.api.editShow(want, edit.focus && !$('sidebar').contains(document.activeElement));
}

function placeEditor() {
  if ($('editor-slot').hidden) return;
  const { x, y, width, height } = $('editor-slot').getBoundingClientRect();
  window.api.editBounds({ x, y, width, height });
}
new ResizeObserver(() => { syncEditor(); }).observe($('work'));
new ResizeObserver(placeEditor).observe($('editor-slot'));
new MutationObserver((changes) => {
  if (!changes.some((c) => c.target.matches('dialog, .menu'))) return;
  syncEditor();
  syncBeside();
}).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open', 'hidden'] });

// The keyboard goes back to the editor after a shortcut or a dialog, but not once the user
// has gone to the file list.
$('sidebar').addEventListener('focusin', () => (edit.focus = false));
window.api.onEditKey((key) => {
  edit.focus = true;
  document.body.dispatchEvent(new KeyboardEvent('keydown', { ...key, bubbles: true, cancelable: true }));
  setTimeout(() => {
    if (edit.shown && edit.shown === state.path && !$('sidebar').contains(document.activeElement) && !document.activeElement.matches('input')) window.api.editShow(edit.shown, true);
  });
});

window.api.onPickerClosed(() => { if (edit.focus && edit.shown) window.api.editShow(edit.shown, true); });

window.api.onEditDirty((path, dirty) => {
  const f = edit.files.get(path);
  if (!f) return;
  f.dirty = dirty;
  if (!dirty && changes.repos.size) followChanges(true);
  updateTools();
  markUnsaved();
});

// ---------- the Markdown preview ----------

window.api.onEditText(async (path, text) => {
  if (path !== state.path || !document.body.classList.contains('previewing')) return;
  if (state.kind === 'html') return window.api.webText(path, text);
  const seq = ++edit.preview;
  const urls = [];
  const fresh = document.createElement('div');
  await renderMarkdown(text, fresh, dirName(path), urls).catch(console.error);
  const page = docEl.querySelector('.pv-text');
  if (seq !== edit.preview || path !== state.path || !page) return urls.forEach((u) => URL.revokeObjectURL(u));
  const at = viewer.scrollTop;
  page.replaceChildren(...fresh.childNodes);
  viewer.scrollTop = at;
  edit.urls.splice(0).forEach((u) => URL.revokeObjectURL(u));
  edit.urls = urls;
});
window.api.onEditScroll((path, at) => {
  if (path === state.path && document.body.classList.contains('previewing')) viewer.scrollTop = at * (viewer.scrollHeight - viewer.clientHeight);
});

$('btn-edit').onclick = () => (state.kind === 'pdf' ? togglePdfEdit() : toggleEdit());
$('btn-edit-save').onclick = () => window.api.editDo('save');
