// Videos and music. The file fills the window rather than being a page that zooms, and is
// streamed by src/media.js as it plays.

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
const SOUND_ONLY = new Set(['mp3', 'm4a', 'aac', 'wav', 'flac', 'ogg', 'opus']);
let quietFile = null;  // the last session's file, which waits for the user to press play

const clock = (s) => {
  const t = Math.floor(s || 0), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60;
  return (h ? `${h}:${String(m).padStart(2, '0')}` : m) + ':' + String(t % 60).padStart(2, '0');
};

// Subtitles named as the video is: talk.srt or talk.en.srt beside talk.mp4. As an address
// for the player, or null.
async function subtitlesFor(path) {
  for (const end of ['.srt', '.vtt', '.en.srt', '.en.vtt']) {
    const r = await window.api.readAhead(withoutExt(path) + end, 2 * MB).catch(() => null);
    if (!r) continue;
    let text = new TextDecoder().decode(r.data);
    if (text.includes('\ufffd')) text = new TextDecoder('windows-1252').decode(r.data);
    return URL.createObjectURL(new Blob([asVtt(text)], { type: 'text/vtt' }));
  }
  return null;
}
const asVtt = (text) => (/^WEBVTT/.test(text) ? text : 'WEBVTT\n\n' + text.replace(/\r/g, '').replace(/(\d+:\d\d:\d\d),(\d{3})/g, '$1.$2'));

async function renderMedia(_bytes, host, path) {
  const autoplay = path !== state.path && follow.opening !== path && quietFile !== path;
  const box = document.createElement('div');
  box.className = 'pv-media';
  box.innerHTML = `<video preload="metadata"></video>
    <div class="media-name" hidden>${icon('media')}<b></b><span></span></div>
    <div class="media-bar" role="toolbar" aria-label="Player">
      <button type="button" class="icon" data-do="play"></button>
      <span class="media-time"></span>
      <input type="range" class="media-seek" min="0" step="any" value="0" aria-label="Position">
      <span class="media-time"></span>
      <button type="button" class="icon" data-do="mute"></button>
      <input type="range" class="media-volume" min="0" max="1" step="0.05" aria-label="Volume">
      <select title="Speed (Ctrl+Up, Ctrl+Down)" aria-label="Speed">${SPEEDS.map((s) => `<option value="${s}">${s}×</option>`).join('')}</select>
      <button type="button" class="icon" data-do="subtitles" title="Subtitles (C)" aria-label="Subtitles" hidden>${icon('subtitles')}</button>
      <button type="button" class="icon" data-do="full" title="Full screen (F)" aria-label="Full screen">${icon('full')}</button>
    </div>`;
  const video = box.querySelector('video');
  const part = (name) => box.querySelector(`[data-do="${name}"]`);
  const [now, total] = box.querySelectorAll('.media-time');
  const seek = box.querySelector('.media-seek'), volume = box.querySelector('.media-volume'), speed = box.querySelector('select');

  const loaded = new Promise((resolve) => {
    video.onloadedmetadata = () => resolve(true);
    video.onerror = () => resolve(false);
  });
  video.src = 'paperview-media://file/' + encodeURIComponent(path);
  if (!(await loaded)) return renderCannotShow(host, path, `Paperview can't play ${baseName(path)}. Another player may.`);
  // A recording made in a browser doesn't say how long it is until it's been to its end.
  if (video.duration === Infinity) {
    await new Promise((resolve) => {
      video.ondurationchange = () => video.duration !== Infinity && resolve();
      setTimeout(resolve, 3000);
      video.currentTime = 1e9;
    });
    video.ondurationchange = null;
    video.currentTime = 0;
  }
  host.append(box);
  const size = new ResizeObserver(() => (box.style.height = viewer.clientHeight + 'px'));
  size.observe(viewer);

  const picture = video.videoWidth > 0;
  box.classList.toggle('sound', !picture);
  if (!picture) {
    box.querySelector('.media-name').hidden = false;
    box.querySelector('b').textContent = baseName(path);
    if (!SOUND_ONLY.has(extOf(path))) box.querySelector('.media-name span').textContent = "Only the sound plays here: this PC can't decode the picture.";
    part('full').hidden = true;
  }

  // The bar leaves a playing picture alone once the pointer rests.
  let idleTimer;
  const stir = () => {
    box.classList.remove('idle');
    clearTimeout(idleTimer);
    if (picture) idleTimer = setTimeout(() => box.classList.toggle('idle', !video.paused && !box.querySelector('.media-bar:hover, .media-bar :focus-visible')), 2200);
  };
  const label = (name, sign, says) => {
    part(name).innerHTML = icon(sign);
    part(name).title = says;
    part(name).setAttribute('aria-label', says.replace(/ \(.*/, ''));
  };
  const showPlay = () => { label('play', video.paused ? 'play' : 'pause', video.paused ? 'Play (Space)' : 'Pause (Space)'); stir(); };
  const showTime = () => {
    now.textContent = clock(video.currentTime);
    total.textContent = clock(video.duration);
    seek.max = Number.isFinite(video.duration) ? video.duration : 0;
    seek.value = video.currentTime;
    seek.setAttribute('aria-valuetext', `${now.textContent} of ${total.textContent}`);
  };
  const showVolume = () => {
    const quiet = video.muted || !video.volume;
    label('mute', quiet ? 'muted' : 'volume', quiet ? 'Sound on (M)' : 'Mute (M)');
    volume.value = quiet ? 0 : video.volume;
    localStorage.setItem('volume', video.volume);
    localStorage.setItem('muted', video.muted ? '1' : '');
  };
  const player = {
    toggle() { video.paused ? video.play().catch(() => {}) : video.pause(); },
    skip(by) { video.currentTime = Math.max(0, Math.min(video.duration || 0, video.currentTime + by)); showTime(); stir(); },
    faster(by) {
      const i = SPEEDS.indexOf(video.playbackRate) + by;
      if (SPEEDS[i]) video.playbackRate = SPEEDS[i];
      stir();
    },
    mute() { video.muted = !video.muted; if (!video.muted && !video.volume) video.volume = 0.5; stir(); },
    full() { if (picture) document.fullscreenElement ? document.exitFullscreen() : box.requestFullscreen().catch(() => {}); },
    subtitles() {
      const track = video.textTracks[0];
      if (!track) return;
      track.mode = track.mode === 'showing' ? 'hidden' : 'showing';
      part('subtitles').setAttribute('aria-pressed', track.mode === 'showing');
      localStorage.setItem('subtitlesOff', track.mode === 'showing' ? '' : '1');
    },
    // Behind the folder's cards a video stops; music goes on.
    behind() { if (picture) video.pause(); },
    type: picture || !SOUND_ONLY.has(extOf(path)) ? 'Video' : 'Music or sound',
    facts: () => [['Length', clock(video.duration)], ...(picture ? [['Size in pixels', `${video.videoWidth} × ${video.videoHeight}`]] : [])],
  };

  video.volume = Number(localStorage.getItem('volume') ?? 1);
  video.muted = Boolean(localStorage.getItem('muted'));
  video.onplay = video.onpause = video.onended = showPlay;
  video.ontimeupdate = video.ondurationchange = video.onseeked = showTime;
  video.onvolumechange = showVolume;
  video.onratechange = () => (speed.value = video.playbackRate);
  video.onerror = () => toast('This stopped playing: the file may be damaged or was moved.', 5000);
  seek.oninput = () => { video.currentTime = seek.value; now.textContent = clock(seek.value); };
  volume.oninput = () => { video.muted = false; video.volume = volume.value; };
  speed.onchange = () => {
    video.playbackRate = Number(speed.value);
    if (!speed.matches(':focus-visible')) speed.blur();  // Space goes back to playing
  };
  for (const b of box.querySelectorAll('[data-do]')) b.onclick = () => ({ play: player.toggle, mute: player.mute, full: player.full, subtitles: player.subtitles })[b.dataset.do]();
  video.onclick = player.toggle;
  video.ondblclick = player.full;
  box.onpointermove = stir;
  speed.value = 1;
  showPlay();
  showTime();
  showVolume();

  const subtitles = picture ? await subtitlesFor(path) : null;
  if (subtitles) {
    const track = Object.assign(document.createElement('track'), { kind: 'subtitles', label: 'Subtitles', src: subtitles });
    video.append(track);
    const on = !localStorage.getItem('subtitlesOff');
    track.track.mode = on ? 'showing' : 'hidden';
    part('subtitles').hidden = false;
    part('subtitles').setAttribute('aria-pressed', on);
  }

  const view = {
    media: player,
    // Where it was left, unless that was the start or the end.
    mark() {
      const t = video.currentTime;
      return { t: t > 3 && t < video.duration - 5 ? t : 0, rate: video.playbackRate };
    },
    toMark({ t, rate }) {
      if (t) video.currentTime = t;
      if (SPEEDS.includes(rate)) video.playbackRate = rate;
    },
    cleanup() {
      clearTimeout(idleTimer);
      size.disconnect();
      video.onerror = video.onpause = null;
      video.pause();
      video.removeAttribute('src');
      video.load();  // lets go of the file
      if (subtitles) URL.revokeObjectURL(subtitles);
    },
  };
  // Once it's the open file, and the one before it has stopped.
  if (autoplay) setTimeout(() => state.view === view && player.toggle());
  return view;
}

// Before the file list and everything else, which have uses of their own for these keys.
window.addEventListener('keydown', (e) => {
  const player = state.view?.media;
  const el = document.activeElement;
  if (!player || showing() !== 'file' || e.altKey || document.querySelector('dialog[open], .menu:not([hidden])')) return;
  if (el.matches('select, textarea, [contenteditable], input:not(.media-seek, .media-volume)')) return;
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  // On another row of the file list, or a pin, the keys are its own.
  const row = el.closest('[role=treeitem]');
  if ((row && !row.classList.contains('current')) || el.closest('#pins')) return;
  if (mod) {
    if (e.shiftKey || (k !== 'arrowup' && k !== 'arrowdown')) return;
    player.faster(k === 'arrowup' ? 1 : -1);
  } else if (e.shiftKey) return;
  else if (k === 'arrowleft' || k === 'arrowright') {
    if (el.matches('.media-volume')) return;
    player.skip(k === 'arrowleft' ? -5 : 5);
  } else if (k === ' ') {
    if (el.matches('button:focus-visible')) return;
    if (!e.repeat) player.toggle();
  } else if (k === 'f') player.full();
  else if (k === 'm') player.mute();
  else if (k === 'c') player.subtitles();
  else return;
  e.preventDefault();
  e.stopImmediatePropagation();
}, true);
