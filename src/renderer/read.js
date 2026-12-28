// Read aloud (Ctrl+Shift+U): the bar, playing one sentence after another, and following
// along on the page. The speech is made in src/voice.

const reader = {
  items: null,        // the sentences being read, from sentencesToRead; null when closed
  at: 0,
  loaded: -1,         // the one the player has
  playing: false,
  made: new Map(),    // sentence -> its speech, or the promise of it
  run: 0,             // goes up with each change of sentence, so a late answer is dropped
  words: [],
  word: -1,
  worker: null,
  asked: new Map(),
  count: 0,
  frame: 0,           // the next look at which word is being said
  rest: 0,
  focus: null,        // what had the keyboard before
};
const player = new Audio();
const VOICE_REST = 60000;  // closed this long, the voice's memory is freed

// 'closed', 'making' while the sentence it's at has no speech yet, 'speaking' or 'paused'.
const readerState = () => (!reader.items ? 'closed' : reader.loaded !== reader.at ? 'making' : reader.playing ? 'speaking' : 'paused');
const readerOpen = () => readerState() !== 'closed';
// The play button pulses while there's something to wait for, after a moment.
const showReader = () => $('read-bar').classList.toggle('waiting', readerState() === 'making');

// ---------- the voice ----------

function voiceWorker() {
  clearTimeout(reader.rest);
  if (reader.worker) return reader.worker;
  const worker = (reader.worker = new Worker('../voice/worker.js', { type: 'module' }));
  worker.onmessage = async ({ data }) => {
    if (data.need) {
      try {
        const bytes = await window.api.voicePart(data.need);
        worker.postMessage({ name: data.need, bytes }, [bytes.buffer]);
      } catch (e) {
        worker.postMessage({ name: data.need, error: e.message });
      }
      return;
    }
    const { resolve, reject } = reader.asked.get(data.id);
    reader.asked.delete(data.id);
    if (data.error) reject(new Error(data.error));
    else resolve(data.sound ? { url: URL.createObjectURL(new Blob([data.sound], { type: 'audio/wav' })), words: data.words } : null);
  };
  worker.onerror = (e) => {
    reader.asked.forEach(({ reject }) => reject(new Error(e.message || 'the voice could not start')));
    dropVoice();
  };
  return worker;
}
function dropVoice() {
  reader.worker?.terminate();
  reader.worker = null;
  reader.asked.clear();
}

function speechOf(i) {
  if (!reader.made.has(i)) {
    const { text, last } = reader.items[i];
    const id = ++reader.count;
    const made = new Promise((resolve, reject) => reader.asked.set(id, { resolve, reject }));
    made.catch(() => {});  // it's reported when its turn to play comes
    voiceWorker().postMessage({ id, text, voice: $('read-voice').value, pause: last ? 0.3 : 0 });
    reader.made.set(i, made);
  }
  return reader.made.get(i);
}
function forgetSpeech(keep = () => false) {
  for (const [i, made] of reader.made) {
    if (keep(i)) continue;
    reader.made.delete(i);
    made.then((m) => m && URL.revokeObjectURL(m.url), () => {});
  }
}

// Whether the voice is here, after asking to download it if it isn't.
async function haveVoice() {
  const size = await window.api.voiceSize();
  if (!size) return true;
  const dialog = $('voice-dialog'), get = $('voice-get'), bar = $('voice-bar'), says = $('voice-says');
  $('voice-size').textContent = fmtSize(size);
  get.disabled = false;
  get.textContent = 'Download';
  bar.hidden = true;
  says.textContent = '';
  dialog.showModal();
  get.focus();
  return new Promise((resolve) => {
    let here = false;
    get.onclick = async () => {
      get.disabled = true;
      bar.hidden = false;
      bar.value = 0;
      says.textContent = '';
      const problem = await window.api.voiceGet();
      if (!dialog.open) return;
      if (!problem) {
        here = true;
        return dialog.close();
      }
      get.disabled = false;
      get.textContent = 'Try again';
      bar.hidden = true;
      says.textContent = `The download didn't finish: ${problem}. What came through so far is kept.`;
    };
    dialog.onclose = () => {
      if (!here) window.api.voiceStop();
      resolve(here);
    };
  });
}
window.api.onVoiceProgress((part) => ($('voice-bar').value = part));
$('voice-cancel').onclick = () => $('voice-dialog').close();

// ---------- reading ----------

function selectedText() {
  const s = getSelection();
  if (!s.rangeCount || s.isCollapsed || !s.toString().trim()) return null;
  const r = s.getRangeAt(0);
  return docEl.contains(r.commonAncestorContainer) ? r.cloneRange() : null;
}

// From the selection, or else from the top of what's in view.
async function readAloud() {
  if (!canRead()) return toast('Word, PDF, Markdown and text files can be read aloud.');
  const within = selectedText();
  if (readerOpen() && !within) return togglePlay();
  const path = state.path;
  const some = within ? getSelection().toString() : docEl.textContent.slice(0, 20000), letters = some.match(/\p{L}/gu)?.length || 0;
  if ((some.match(/\p{Script=Latin}/gu)?.length || 0) < letters * 0.3) return toast('Read aloud only speaks English so far.', 4000);
  if (!(await haveVoice()) || path !== state.path || !canRead()) return;
  await busy(state.view?.ensureText?.());
  if (path !== state.path || !canRead()) return;
  const items = sentencesToRead(within);
  if (!items.length) return toast(state.kind === 'pdf' ? 'There is no text to read here. In a scan, the text is part of the picture.' : 'There is no text to read here.', 4000);
  stopReading();
  getSelection().empty();
  reader.items = items;
  reader.focus = document.activeElement;
  showMarkBar(false);
  $('read-bar').hidden = false;
  document.body.classList.add('reading');
  $('btn-read').setAttribute('aria-pressed', true);
  $('read-play').focus();  // or Space would go to the file list
  const top = viewer.getBoundingClientRect().top;
  const first = within ? 0 : items.findIndex((it) => it.range.getBoundingClientRect().bottom > top + 4);
  setPlaying(true);
  playAt(Math.max(0, first), true);
}

function stopReading() {
  if (!readerOpen()) return;
  reader.run++;
  setPlaying(false);
  player.removeAttribute('src');
  forgetSpeech();
  Object.assign(reader, { items: null, loaded: -1, words: [], word: -1 });
  showReader();
  CSS.highlights.delete('reading');
  CSS.highlights.delete('reading-word');
  if ($('read-bar').contains(document.activeElement)) reader.focus?.isConnected ? reader.focus.focus({ preventScroll: true }) : document.activeElement.blur();
  $('read-bar').hidden = true;
  document.body.classList.remove('reading');
  $('btn-read').setAttribute('aria-pressed', false);
  reader.rest = setTimeout(dropVoice, VOICE_REST);
}

function setPlaying(on) {
  reader.playing = on;
  const b = $('read-play'), name = on ? 'Pause' : 'Play';
  b.innerHTML = icon(on ? 'pause' : 'play');
  b.title = `${name} (Space)`;
  b.setAttribute('aria-label', name);
  if (!on) player.pause();
}

function togglePlay() {
  setPlaying(!reader.playing);
  if (readerState() === 'speaking') startPlayer();
}
function startPlayer() {
  player.play().then(() => {
    cancelAnimationFrame(reader.frame);
    followWords();
  }, () => {});
}

// jumped: the user picked the sentence, so the page goes to it wherever they were looking.
// step: which way to go on from a sentence the voice has nothing for.
async function playAt(i, jumped = false, step = 1) {
  if (i < 0 || i >= reader.items.length) return i < 0 ? undefined : stopReading();
  const run = ++reader.run;
  const follow = jumped || inSight(reader.items[reader.at].range);
  Object.assign(reader, { at: i, loaded: -1, words: [], word: -1 });
  showReader();
  player.pause();
  CSS.highlights.set('reading', new Highlight(reader.items[i].range));
  CSS.highlights.delete('reading-word');
  if (follow) bringIntoSight(reader.items[i].range);
  forgetSpeech((n) => n >= i - 1 && n <= i + 3);
  let made;
  try {
    made = await speechOf(i);
  } catch (e) {
    if (run !== reader.run) return;
    stopReading();
    dropVoice();  // it would go on failing: the next try starts afresh
    return toast('Could not read this aloud: ' + e.message, 5000);
  }
  if (run !== reader.run) return;
  if (!made) return i + step < 0 ? playAt(i + 1, jumped) : playAt(i + step, jumped, step);
  Object.assign(reader, { loaded: i, words: made.words });
  showReader();
  player.src = made.url;
  if (readerState() === 'speaking') startPlayer();
  for (let n = i + 1; n <= i + 3 && n < reader.items.length; n++) speechOf(n);
}
player.onended = () => readerOpen() && playAt(reader.at + 1);

// Highlights the word being said.
function followWords() {
  if (readerState() !== 'speaking') return;
  const now = player.currentTime;
  const w = reader.words.findLastIndex((x) => x[2] <= now);
  if (w !== reader.word) {
    reader.word = w;
    const { passage, from } = reader.items[reader.at];
    if (w >= 0) CSS.highlights.set('reading-word', new Highlight(passage.range(from + reader.words[w][0], from + reader.words[w][1])));
  }
  reader.frame = requestAnimationFrame(followWords);
}

function inSight(range) {
  const r = range.getBoundingClientRect(), view = viewer.getBoundingClientRect();
  return r.bottom > view.top && r.top < view.bottom;
}
function bringIntoSight(range) {
  const r = range.getBoundingClientRect(), view = viewer.getBoundingClientRect();
  // The bar covers the last 70 pixels.
  if (r.top < view.top + 20 || r.bottom > view.bottom - 70) viewer.scrollTop += r.top - view.top - view.height / 4;
}

// ---------- the bar ----------

function setReadSpeed(speed) {
  const input = $('read-speed');
  input.value = speed;
  $('read-rate').textContent = Number(input.value).toFixed(1) + '×';
  player.defaultPlaybackRate = player.playbackRate = Number(input.value);
  localStorage.setItem('readSpeed', input.value);
}
setReadSpeed(localStorage.getItem('readSpeed') || 1);
$('read-voice').value = localStorage.getItem('readVoice') || 'af_heart';
$('read-speed').oninput = (e) => setReadSpeed(e.target.value);
$('read-voice').onchange = (e) => {
  localStorage.setItem('readVoice', e.target.value);
  forgetSpeech();
  playAt(reader.at);
};
$('btn-read').onclick = () => (readerOpen() ? stopReading() : readAloud());
$('read-play').onclick = togglePlay;
$('read-prev').onclick = () => playAt(reader.at - 1, true, -1);
$('read-next').onclick = () => playAt(reader.at + 1, true);
$('read-close').onclick = stopReading;

// Clicking a sentence while reading goes on from there.
viewer.addEventListener('click', (e) => {
  if (!readerOpen() || !getSelection().isCollapsed || e.target.closest('a, button, input, .stamp')) return;
  const spot = document.caretPositionFromPoint(e.clientX, e.clientY);
  const i = spot ? reader.items.findIndex((it) => it.range.isPointInRange(spot.offsetNode, spot.offset)) : -1;
  if (i >= 0) playAt(i, true);
});

document.addEventListener('keydown', (e) => {
  const mod = e.ctrlKey || e.metaKey;
  if (e.defaultPrevented || document.querySelector('dialog[open], .menu:not([hidden])')) return;
  if (mod && e.shiftKey && Languages.shortcutKey(e) === 'u') { e.preventDefault(); return void readAloud(); }
  const el = document.activeElement;
  if (!readerOpen() || el.isContentEditable || el.matches('input:not(#read-speed), textarea')) return;
  if (e.key === ' ' && !mod && !el.matches('button, select, [role=treeitem]')) togglePlay();
  else if (e.key === 'Escape' && !findOpen() && !state.selected) stopReading();
  else if (mod && !e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) $(e.key === 'ArrowLeft' ? 'read-prev' : 'read-next').onclick();
  else if (mod && !e.shiftKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) setReadSpeed(Number($('read-speed').value) + (e.key === 'ArrowUp' ? 0.1 : -0.1));
  else return;
  e.preventDefault();
});
