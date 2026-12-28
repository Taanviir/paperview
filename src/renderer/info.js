// The info panel on the right (Ctrl+I): the open file's details, its document properties
// and an outline to jump through.

const infoShown = () => !$('info-panel').inert;

function setInfo(shown, still) {
  if (shown === infoShown()) return;
  localStorage.setItem('infoShown', shown ? '1' : '');
  if (shown && panel.shown) showPanel(false, true);
  if (shown && picks.row !== null) readRow(null);
  putSide($('info-panel'), shown, still);
  if (shown) updateInfo();
}

const fmtSize = (n) => n < 1024 ? n + ' bytes' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
const fmtDate = (t) => t ? new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '';

// Title, author and dates from an Office file's docProps/core.xml.
async function officeProps(bytes) {
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) return [];  // not a zip, such as .xls or .csv
  try {
    const zip = await JSZip.loadAsync(bytes);
    const core = await zip.file('docProps/core.xml')?.async('string');
    if (!core) return [];
    const xml = new DOMParser().parseFromString(core, 'application/xml');
    const get = (tag) => xml.getElementsByTagNameNS('*', tag)[0]?.textContent.trim() || '';
    return [
      ['Title', get('title')], ['Subject', get('subject')], ['Author', get('creator')],
      ['Last saved by', get('lastModifiedBy')], ['Created', fmtDate(Date.parse(get('created')))],
      ['Saved', fmtDate(Date.parse(get('modified')))],
    ];
  } catch {
    return [];
  }
}

// Headings as drawn: Word's heading styles, and Markdown's h1 to h3.
function headingOutline() {
  const out = [];
  for (const el of docEl.querySelectorAll('h1, h2, h3, p[class*="_heading"], p[class*="_title"]')) {
    const m = /_heading-?(\d)/.exec(el.className);
    const level = el.tagName[0] === 'H' ? Number(el.tagName[1]) : m ? Number(m[1]) : 1;
    const title = el.textContent.trim();
    if (title && level <= 3) out.push({ title, level, go: () => (viewer.scrollTop += el.getBoundingClientRect().top - viewer.getBoundingClientRect().top - 16) });
  }
  return out.slice(0, 500);
}

let infoSeq = 0;
async function updateInfo() {
  if (!infoShown()) return;
  const seq = ++infoSeq;
  const props = $('info-props');
  const outline = $('info-outline');
  if (!state.path) {
    props.replaceChildren(Object.assign(document.createElement('p'), { className: 'none', textContent: 'No file is open.' }));
    outline.replaceChildren();
    $('info-outline-head').hidden = true;
    return;
  }
  const path = state.path;
  const rows = [['Type', state.view?.media?.type || FileTypes.KINDS[state.kind]?.label.replace(/s$/, '') || `${extOf(path).toUpperCase()} file`.trim()], ['Folder', dirName(path)]];
  const all = pages();
  if (all.length && ['docx', 'pdf', 'pptx'].includes(state.kind)) rows.push([state.kind === 'pptx' ? 'Slides' : 'Pages', String(all.length)]);
  rows.push(...(state.view?.media?.facts() || []));
  if (state.view?.pixels) rows.push(['Size in pixels', state.view.pixels.join(' × ')]);
  const [stat, extra, list] = await Promise.all([
    window.api.fileInfo(path).catch(() => null),
    state.view?.info?.() ?? (['docx', 'pptx', 'sheet'].includes(state.kind) ? officeProps(state.data) : []),
    state.view?.outline?.() ?? headingOutline(),
  ]);
  if (seq !== infoSeq || path !== state.path) return;
  if (stat) rows.push(['File size', fmtSize(stat.size)], ['Modified', fmtDate(stat.modified)], ['Created', fmtDate(stat.created)]);
  if (state.view?.missing?.length) rows.push(['Fonts not on this PC', sayMissing(state.view.missing)]);
  // The file on disk, then what the document says about itself: both have their own dates.
  const section = (title, pairs) => {
    const filled = pairs.filter(([, v]) => v);
    if (!filled.length) return [];
    const dl = Object.assign(document.createElement('dl'), { className: 'facts beside' });
    for (const [k, v] of filled) {
      const dt = document.createElement('dt');
      dt.textContent = k;
      const dd = document.createElement('dd');
      // A path breaks after its slashes, not in the middle of a name.
      dd.append(...(k === 'Folder' ? v.split(/(?<=[\\/])/).flatMap((part) => [part, document.createElement('wbr')]) : [v]));
      dl.append(dt, dd);
    }
    return title ? [Object.assign(document.createElement('h3'), { textContent: title }), dl] : [dl];
  };
  props.replaceChildren(...section(null, rows), ...section('Document', extra));
  $('info-outline-head').hidden = !list.length;
  outline.replaceChildren(...list.map((item) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = item.title;
    b.style.setProperty('--level', item.level - 1);
    b.onclick = item.go;
    return b;
  }));
}

$('btn-info').onclick = (e) => setInfo(!infoShown(), !e.detail);
$('info-close').onclick = (e) => setInfo(false, !e.detail);
if (localStorage.getItem('infoShown')) setInfo(true, true);
