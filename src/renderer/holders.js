// Files that hold others: zips, listed, and emails with their attachments. src/inside takes one
// out when it's clicked. Also photos from iPhones, which a worker turns into ones Chromium knows.

// ---------- files from inside others ----------

// Their path in Paperview's own folder -> the file they're from.
const cameFrom = new Map();
async function openInside(taking) {
  const from = state.path;
  try {
    const path = await busy(taking);
    if (!path || from !== state.path) return;
    cameFrom.set(path, from);
    await openPath(path);
  } catch (e) {
    toast(e.message.replace(/^Error invoking remote method '[^']*': (Error: )?/, ''), 5000);
  }
}

// ---------- zips ----------

async function renderZip(_bytes, host, path) {
  const { files, whole } = await window.api.zipList(path);
  const page = document.createElement('div'), folders = Map.groupBy(files.map((f, n) => ({ ...f, n })), ({ name }) => name.slice(0, name.lastIndexOf('/') + 1));
  page.className = 'pv-page pv-text pv-zip';
  for (const [folder, inIt] of [...folders].sort(([a], [b]) => byName(a, b))) {
    const list = document.createElement('ul');
    if (folder) page.append(Object.assign(document.createElement('h3'), { textContent: folder.slice(0, -1).replaceAll('/', ' › ') }));
    list.append(...inIt.sort((a, b) => byName(a.name, b.name)).map(({ name, size, locked, n }) => {
      const row = document.createElement('li'), button = document.createElement('button');
      button.type = 'button';
      button.innerHTML = `${icon(iconOf(name), 'kind')}<span></span><small></small>`;
      button.children[1].textContent = baseName(name);
      button.children[2].textContent = locked ? 'Locked with a password' : fmtSize(size);
      button.disabled = locked || Boolean(window.api.looking);
      button.onclick = () => openInside(window.api.zipOpen(path, n));
      row.append(button);
      return row;
    }));
    page.append(list);
  }
  if (!files.length) page.append(Object.assign(document.createElement('p'), { className: 'sheet-empty', textContent: 'This zip file is empty.' }));
  if (!whole) page.append(Object.assign(document.createElement('p'), { className: 'sheet-note', textContent: `Showing the first ${files.length.toLocaleString()} files.` }));
  host.append(page);
}

// ---------- emails ----------

// An email's own look stays inside it: its rules apply under .mail-body only, and read again from
// what the browser made of them, they can't end that early. Nothing loads from the internet: the page's policy forbids it.
function styleWithin(css) {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  const rules = (list) => [...list].map((r) => (r instanceof CSSMediaRule ? `@media ${r.conditionText} { ${rules(r.cssRules)} }` : r instanceof CSSStyleRule ? r.cssText : '')).join('\n');
  return `@scope (.mail-body) { ${rules(sheet.cssRules)} }`;
}

let purify;
async function mailBody({ html, text, attachments }, urls) {
  const body = document.createElement('div');
  body.className = 'mail-body';
  if (!html) {
    body.classList.add('plain');
    body.textContent = text.trim();
    return body;
  }
  purify ||= (await import(NODE_MODULES + 'dompurify/dist/purify.es.mjs')).default;
  const clean = purify.sanitize(html, { WHOLE_DOCUMENT: true, RETURN_DOM: true, FORBID_TAGS: ['form', 'input', 'button', 'textarea', 'select', 'dialog', 'video', 'audio', 'svg', 'math', 'link', 'base'], FORBID_ATTR: ['id', 'name', 'popover'], ALLOW_DATA_ATTR: false, ADD_TAGS: ['style'], ALLOWED_URI_REGEXP: /^(https?|mailto|cid|data):/i });
  for (const style of clean.querySelectorAll('style')) {
    body.append(Object.assign(document.createElement('style'), { textContent: styleWithin(style.textContent) }));
    style.remove();
  }
  for (const img of clean.querySelectorAll('img')) {
    img.removeAttribute('srcset');
    const src = img.getAttribute('src') || '', inIt = /^cid:/i.test(src) && attachments.find((a) => a.id && [src.slice(4), decodeURIComponent(src.slice(4).replace(/%(?![\da-f]{2})/gi, '%25'))].includes(a.id));
    if (inIt) {
      inIt.shown = true;
      urls.push(img.src = URL.createObjectURL(new Blob([inIt.data], { type: inIt.type.startsWith('image/') ? inIt.type : '' })));
    } else if (!/^data:image\//i.test(src)) img.remove();
  }
  const inner = document.createElement('div'), old = clean.querySelector('body') || clean;
  for (const name of ['style', 'bgcolor', 'dir', 'class']) if (old.hasAttribute?.(name)) inner.setAttribute(name, old.getAttribute(name));
  inner.append(...old.childNodes);
  body.append(inner);
  return body;
}

async function renderMail(bytes, host, path) {
  const { readEml, readMsg } = await import('./mail.mjs');
  const mail = extOf(path) === 'msg' ? readMsg(bytes, (await import(NODE_MODULES + 'xlsx/xlsx.mjs')).CFB) : await readEml(bytes);
  const page = document.createElement('div'), head = document.createElement('header'), urls = [], body = await mailBody(mail, urls);
  page.className = 'pv-page pv-text pv-mail';
  const line = (tag, text, className = '') => text && head.append(Object.assign(document.createElement(tag), { textContent: text, className }));
  line('h1', mail.subject || 'No subject');
  line('p', mail.from, 'from');
  line('p', mail.to && 'To ' + mail.to);
  line('p', mail.cc && 'Cc ' + mail.cc);
  line('p', mail.date && new Date(mail.date).toLocaleString('en-GB', { dateStyle: 'full', timeStyle: 'short' }));
  page.append(head);
  const rest = mail.attachments.filter((a) => !a.shown);
  if (rest.length) {
    const list = document.createElement('ul');
    list.append(...rest.map((a) => {
      const row = document.createElement('li'), button = document.createElement('button');
      button.type = 'button';
      button.innerHTML = `${icon(iconOf(a.name), 'kind')}<span></span><small></small>`;
      button.children[1].textContent = baseName(a.name);
      button.children[2].textContent = fmtSize(a.data.length);
      button.disabled = Boolean(window.api.looking);
      button.onclick = () => openInside(window.api.mailOpen(a.name, a.data));
      row.append(button);
      return row;
    }));
    page.append(list);
  }
  // The frame around it keeps it in: its own rules can't change what isn't under them.
  const frame = Object.assign(document.createElement('div'), { className: 'mail-frame' });
  frame.append(body);
  page.append(frame);
  host.append(page);
  return () => urls.forEach((u) => URL.revokeObjectURL(u));
}

// ---------- iPhone photos ----------

const isHeic = (path) => ['heic', 'heif'].includes(extOf(path));
const heic = { worker: null, waiting: new Map(), asked: 0 };
// The photo as a JPEG, upright.
function jpegOf(bytes) {
  if (!heic.worker) {
    heic.worker = new Worker('heic-worker.js', { type: 'module' });
    heic.worker.onmessage = ({ data: { id, blob, error } }) => {
      const { resolve, reject } = heic.waiting.get(id);
      heic.waiting.delete(id);
      error ? reject(new Error(error)) : resolve(blob);
    };
    heic.worker.onerror = (e) => {
      for (const { reject } of heic.waiting.values()) reject(new Error(e.message));
      heic.waiting.clear();
      heic.worker = null;
    };
  }
  return new Promise((resolve, reject) => {
    const id = ++heic.asked;
    heic.waiting.set(id, { resolve, reject });
    heic.worker.postMessage({ id, bytes });
  });
}
