// ---------- the download ----------

const id = (name) => document.getElementById(name);
const linux = /Linux/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent);
function offer(system) { id('get-windows').hidden = system !== 'windows'; id('get-linux').hidden = system !== 'linux'; }
offer(linux ? 'linux' : 'windows');
for (const b of document.querySelectorAll('[data-other]')) b.onclick = () => { offer(b.dataset.other); id('get-' + b.dataset.other).querySelector('a, button').focus(); };

const steps = id('steps');
document.querySelector('[data-setup]').addEventListener('click', () => steps.showModal());
// Browsers that don't know closedby yet.
if (!('closedBy' in HTMLDialogElement.prototype)) steps.addEventListener('click', (e) => {
  if (e.target !== steps) return;
  const r = steps.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) steps.close();
});

let clear = 0;
id('copy').onclick = async (e) => {
  const tip = e.currentTarget.nextElementSibling;
  clearTimeout(clear);
  tip.textContent = '';
  let said = 'Copied';
  try { await navigator.clipboard.writeText(id('command').textContent.trim()); } catch { said = 'Copy failed'; getSelection().selectAllChildren(id('command')); }
  requestAnimationFrame(() => (tip.textContent = said));
  clear = setTimeout(() => (tip.textContent = ''), 2000);
};
