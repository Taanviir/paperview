// History: the open file beside one of its earlier versions, in Compare, with a list to pick
// another from and a button to go back to it. src/history keeps them.

const hasHistory = () => historyOn && ['file', 'page', 'comparison'].includes(showing()) && !['media', 'other', 'archive'].includes(state.kind) && !cameFrom.has(state.path);

function whenSaved(time) {
  const at = new Date(time), days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(time).setHours(0, 0, 0, 0)) / 864e5);
  const day = days === 0 ? 'Today' : days === 1 ? 'Yesterday' : at.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(at.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) });
  return `${day} ${at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}

async function showHistory(id) {
  const { path } = state;
  if (state.stamps.length) return toast('Save or remove the items on this file first.', 4000);
  const all = await busy(window.api.historyList(path));
  if (path !== state.path) return;
  if (!all.length) return toast('No earlier versions of this file yet. Paperview keeps one each time it changes.', 5000);
  const version = all.find((v) => v.id === id) || all[0];
  if (compare) await openPath(path, true);
  const mine = (comparing = {}), bytes = await busy(window.api.historyRead(path, version.id));
  if (path !== state.path || mine !== comparing) return;
  if (!(await putBeside(path, bytes, ['Now', whenSaved(version.time)], false, mine))) return toast('This version could not be shown.', 5000);
  if (mine !== comparing || !compare) return;
  compare.version = version.id;
  $('history-pick').replaceChildren(...all.map((v) => new Option(whenSaved(v.time), v.id, false, v === version)));
  $('history-tools').hidden = false;
}
$('btn-history').onclick = () => showHistory();
$('history-pick').onchange = () => showHistory(Number($('history-pick').value));
$('history-restore').onclick = async () => {
  const { path } = state;
  try { await window.api.historyRestore(path, compare.version); } catch (e) { return toast(e.message, 6000); }
  if (path !== state.path) return;
  await openPath(path, true);
  toast('Restored. The version it replaced is in the history too.', 5000);
};
$('history-forget').onclick = async () => {
  const { path } = state;
  if (await window.api.historyForget(path) && path === state.path) await closeCompare();
};
