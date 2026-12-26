// What the window shows. It's always one of these: the first that holds, so that each part of
// the app asks this one list instead of ruling out the others by itself.
const SHOWS = [
  ['folder', () => browsing()],
  ['nothing', () => !state.path],
  ['presentation', () => state.presenting],
  ['comparison', () => Boolean(compare)],
  ['editor', () => edit.files.has(state.path)],
  ['changes', () => Boolean(state.view?.changes)],  // a file beside what it was
  ['pages', () => pageTools.on],  // a PDF's pages, to move, turn and delete
  ['page', () => state.kind === 'html' && !web.code],
  ['file', () => true],
];
const showing = () => SHOWS.find(([, holds]) => holds())[0];

const editActive = () => showing() === 'editor';
// An HTML file as the page it is, also as the preview beside its editor.
const webShown = () => showing() === 'page' || (state.kind === 'html' && editActive() && document.body.classList.contains('previewing'));
const canRead = () => showing() === 'file' && ['docx', 'pdf', 'text'].includes(state.kind) && !docEl.querySelector('.pv-cannot');
