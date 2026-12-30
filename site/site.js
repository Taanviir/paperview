const $ = (id) => document.getElementById(id);

// ---------- the files ----------

const tabs = [...document.querySelectorAll('.files [role=tab]')];
const shots = [...document.querySelectorAll('#shot img')];
let at = 0;

function show(i, focus) {
  const step = i > at ? 1 : -1;
  at = (i + tabs.length) % tabs.length;
  tabs.forEach((t, n) => { t.setAttribute('aria-selected', n === at); t.tabIndex = n === at ? 0 : -1; });
  shots.forEach((s, n) => (s.hidden = n !== at));
  $('shot').classList.add('moved');
  shots[at].style.setProperty('--from', step * 14 + 'px');
  $('shot').setAttribute('aria-labelledby', tabs[at].id);
  if (focus) tabs[at].focus();
}
tabs.forEach((t, i) => (t.onclick = () => show(i)));
document.addEventListener('keydown', (e) => {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (!step || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || $('steps').open) return;
  e.preventDefault();
  show(at + step, document.activeElement.role === 'tab');
});
// The rest load once the page is there, so a click doesn't wait.
addEventListener('load', () => shots.forEach((s) => (s.loading = 'eager')));

// ---------- installing on Linux ----------

$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('command').textContent);
    $('copy').textContent = 'Copied';
    setTimeout(() => ($('copy').textContent = 'Copy'), 2000);
  } catch { getSelection().selectAllChildren($('command')); }
};
if (/Linux/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent)) document.querySelector('.install').open = true;

// ---------- the signature ----------

const pad = $('pad');
const ink = pad.getContext('2d');
let last = null;

function fitPad() {
  const { width, height } = pad.getBoundingClientRect();
  pad.width = width * devicePixelRatio;
  pad.height = height * devicePixelRatio;
  ink.scale(devicePixelRatio, devicePixelRatio);
  Object.assign(ink, { lineWidth: 2.6, lineCap: 'round', lineJoin: 'round', strokeStyle: '#24418f', fillStyle: '#24418f' });
  signed(false);
}
function signed(yes) {
  $('clear').hidden = !yes;
  $('says').textContent = yes ? 'Signed, ' + new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : 'Sign here';
}
const where = (e) => { const r = pad.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
pad.onpointerdown = (e) => {
  if (e.button) return;
  last = where(e);
  last.mid = last;
  pad.setPointerCapture(e.pointerId);
  ink.beginPath();
  ink.arc(last.x, last.y, ink.lineWidth / 2, 0, Math.PI * 2);
  ink.fill();
  signed(true);
};
pad.onpointermove = (e) => {
  if (!last) return;
  for (const p of e.getCoalescedEvents?.() || [e]) {
    const now = where(p), mid = { x: (last.x + now.x) / 2, y: (last.y + now.y) / 2 };
    ink.beginPath();
    ink.moveTo(last.mid.x, last.mid.y);
    ink.quadraticCurveTo(last.x, last.y, mid.x, mid.y);
    ink.stroke();
    last = { ...now, mid };
  }
};
pad.onpointerup = pad.onpointercancel = () => (last = null);
$('clear').onclick = fitPad;
let width = innerWidth;
addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; fitPad(); } });
fitPad();

// ---------- the download ----------

for (const a of document.querySelectorAll('.download')) a.addEventListener('click', () => $('steps').showModal());
$('steps').onclick = (e) => { if (e.target === $('steps')) $('steps').close(); };
