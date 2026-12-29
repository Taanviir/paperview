// Loading ahead: the files next to the open one, and the one under the pointer, are read
// and drawn out of sight, so moving to them only swaps them in.

const ahead = { files: new Map(), timer: 0, point: null, pointTimer: 0, input: 0 };
const MB = 1024 * 1024;
const READ_AHEAD = 25 * MB;
// Drawing holds the page up while it runs, so only files that draw in a moment.
const DRAW_AHEAD = { docx: 3 * MB, pdf: 25 * MB, image: 10 * MB, pptx: 8 * MB, sheet: 3 * MB, text: MB / 4, html: MB / 4, mail: 2 * MB, other: MB / 4 };

// Drawing ahead waits for the user to pause, except after a single arrow key: the next one
// is likely to ask for that very file.
for (const type of ['keydown', 'wheel', 'pointerdown']) {
  window.addEventListener(type, (e) => { if (e.repeat || !e.key?.startsWith('Arrow')) ahead.input = performance.now(); }, { capture: true, passive: true });
}

// The scrollbar is dragged without any of those.
viewer.addEventListener('scroll', () => (ahead.input = performance.now()), { passive: true });

// Whether the user has paused.
const resting = (ms = 250) => performance.now() - ahead.input >= ms;
async function rest(ms) { while (!resting(ms)) await new Promise((r) => setTimeout(r, 40)); }

function lookAhead() {
  clearTimeout(ahead.timer);
  ahead.timer = setTimeout(fillAhead, 60);
}

async function fillAhead() {
  const { prev, next } = neighbours();
  const want = [ahead.point, ...(follow.forward ? [next, prev] : [prev, next])].filter((p) => p && p !== state.path && !wantsDiff(p) && !isDeleted(p));
  for (const [p, a] of ahead.files) if (!want.includes(p)) { ahead.files.delete(p); dropAhead(a); }
  const turn = (ahead.turn = {});
  for (const p of want) {
    if (turn !== ahead.turn) return;
    if (!ahead.files.has(p)) {
      const a = { path: p };
      ahead.files.set(p, a);
      a.work = readAhead(a).catch(() => {});
    }
    await ahead.files.get(p).work;
  }
}

async function readAhead(a) {
  const kind = kindOf(a.path);
  const r = await window.api.readAhead(a.path, READ_AHEAD);
  if (!r) return;
  a.stamp = r.stamp;
  a.bytes = r.data;
  if (!(a.bytes.length <= DRAW_AHEAD[kind])) return;
  // Not while the user is scrolling or typing. Once the file is asked for, openPath draws it.
  while (!a.wanted && !a.dropped && !resting()) await new Promise((r) => setTimeout(r, 40));
  if (a.wanted || a.dropped) return;
  const stage = document.createElement('div');
  stage.className = 'stage';
  $('ahead').append(stage);
  try {
    const r = await RENDERERS[kind](a.bytes, stage, a.path, 0);
    a.cleanup = r?.cleanup;
    a.view = r || null;
    a.stage = stage;
  } catch {
    stage.remove();  // opening it says what's wrong
  }
  if (a.dropped) dropAhead(a);
}

function dropAhead(a) {
  a.dropped = true;
  a.stage?.remove();
  a.cleanup?.();
  a.stage = a.cleanup = a.bytes = null;
}

// The file as it was loaded ahead, or null. A file on this PC answers within a few ms
// whether it changed since. WSL can take longer; then it's shown at once, and `same` tells
// openPath to read it again if it did.
async function takeAhead(path) {
  const a = ahead.files.get(path);
  if (!a) return null;
  ahead.files.delete(path);
  a.wanted = true;
  await a.work;
  if (!a.bytes) return null;
  a.same = window.api.openAhead(path, a.stamp).catch(() => false);
  if (await Promise.race([a.same, new Promise((r) => setTimeout(r, 25, true))])) return a;
  dropAhead(a);
  return null;
}

// Minimized, Paperview gives back what it holds only to be quick. The next move fills it again.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  clearTimeout(ahead.timer);
  ahead.turn = null;
  for (const a of ahead.files.values()) dropAhead(a);
  ahead.files.clear();
  state.view?.away?.();
  window.api.clearCache();
});

// The pointer or the keyboard rests on a file: it's likely next.
function pointAt(path) {
  clearTimeout(ahead.pointTimer);
  if (!path || path === ahead.point) return;
  ahead.pointTimer = setTimeout(() => { ahead.point = path; lookAhead(); }, 60);
}
