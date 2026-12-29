// What the interface tests do, in order, in one window. Each says what a person would notice.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

module.exports = ({ saveInPanel, main, pageAt, wait, app, docs, repo, userData, asked, answerQuestions, agreeOnce, forgive, saveAs }) => {
  const row = (name) => `document.querySelector('#doc-list li[title$=${JSON.stringify('\\\\' + name)}]')`;
  const showing = (name) => main.until(`document.title.startsWith(${JSON.stringify(name + ' ')}) && document.getElementById('folder-view').hidden`, `${name} to open`);
  const says = (text) => main.until(`document.getElementById('doc').innerText.includes(${JSON.stringify(text)})`, `"${text}" on the page`);
  const open = async (name) => { await main.click(row(name)); await showing(name); };
  const openAt = async (p) => { await main.js(`openPath(${JSON.stringify(p)})`); await showing(path.basename(p)); };
  // A folder at the top of the sidebar's list, by its name, and the one that's open.
  const top = (name) => `[...document.querySelectorAll('#doc-list li.top')].find((l) => l.querySelector('.name').textContent === ${JSON.stringify(name)})`;
  const opened = "document.querySelector('#doc-list li.top[aria-expanded=true] .name')?.textContent";
  const goTo = async (dir) => { await main.js(`openFolder(${JSON.stringify(dir)})`); await main.until(`state.root === ${JSON.stringify(dir)} && listDone()`, `${dir} to be listed`); };
  const cleanUp = async (...paths) => {
    await openAt(path.join(docs, 'notes.txt'));
    for (const p of paths) fs.rmSync(p, { recursive: true, force: true });
    await main.js('rereadFolder()');
  };
  const more = async (button) => {
    if (await main.js(`document.getElementById('more-menu').contains(document.querySelector('${button}'))`)) await main.click('#btn-more');
    if (await main.js(`document.getElementById('beside-menu').contains(document.querySelector('${button}'))`)) {
      await main.click('#btn-beside');
      if (await main.js("document.getElementById('beside-menu').hidden")) return;  // the only one there
    }
    await main.click(button);
  };
  // One of the tools to mark up with, whose bar is opened first.
  const mark = async (button) => {
    if (await main.js("document.getElementById('mark-bar').hidden")) await more('#btn-mark');
    await main.click(button);
  };
  const shown = (id) => `!document.getElementById('${id}').hidden`;
  const count = "document.getElementById('find-count').textContent";
  const inView = "(() => { const r = finder.ranges[finder.index]; if (!r) return false; const b = r.getBoundingClientRect(), v = viewer.getBoundingClientRect(); return b.height > 0 && b.top >= v.top && b.bottom <= v.bottom && r.toString().toLowerCase(); })()";
  const bar = (text) => main.until(`document.getElementById('file-bar').innerText.replace(/\\s+/g, ' ').includes(${JSON.stringify(text)})`, `"${text}" in the bar`);
  // Whether the Open panel shows. Its page can't tell: to itself it's always visible.
  const panelShows = async (on) => {
    const { contents } = await pageAt(/picker\/index\.html/);
    const view = require('electron').BrowserWindow.getAllWindows().flatMap((w) => w.contentView.children).find((v) => v.webContents === contents);
    for (let i = 0; view.getVisible() !== on; i++) { assert(i < 300, `the panel to ${on ? 'open' : 'close'}`); await wait(30); }
  };

  // Adds text to the open file from the menu, saves a copy, and returns the copy.
  async function addTextAndSave(name) {
    // On a PDF, a click says where.
    if (await main.js("state.kind === 'pdf'")) await textOnPdf();
    else await mark('#btn-text');
    await main.until('document.activeElement.isContentEditable', 'the new text to take typing');
    await main.type('Signed by Ada');
    assert.equal(await main.js("document.querySelector('.stamp .text').innerText"), 'Signed by Ada');
    const target = saveAs(name);
    await main.click('#btn-save');
    await showing(name);
    assert.equal(await main.js("document.querySelectorAll('.stamp').length"), 0);
    return fs.readFileSync(target);
  }

  // All that a PDF's streams say, also those that no page shows.
  async function wordsIn(file) {
    const { PDFDocument, PDFRawStream, decodePDFRawStream } = require('./pdf-lib.min.js');
    const { context } = await PDFDocument.load(fs.readFileSync(file), { updateMetadata: false });
    const all = context.enumerateIndirectObjects().flatMap(([, o]) => (o instanceof PDFRawStream && !/Image|FontFile|Length1/.test(o.dict) ? [Buffer.from(decodePDFRawStream(o).decode()).toString('latin1')] : [])).join('\n');
    return all + all.replace(/<([0-9A-Fa-f]+)>/g, (_m, hex) => Buffer.from(hex, 'hex').toString('latin1'));
  }

  const textOnPdf = async () => { await main.js("startPdfEdit('text')"); await clickAt(await emptySpot()); };
  const clickAt = async (at, clickCount = 1) => {
    await main.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...at });
    for (const type of ['mousePressed', 'mouseReleased']) await main.send('Input.dispatchMouseEvent', { type, ...at, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount });
  };
  // A place on the first page, by how far across and down it is.
  const emptySpot = (x = 0.3, y = 0.4) => main.until(`(() => { if (!pdfEdit.on) return null; pages()[0].scrollIntoView(); const r = pages()[0].getBoundingClientRect(); return { x: r.left + r.width * ${x}, y: r.top + r.height * ${y} }; })()`, 'the PDF to be ready to edit');
  // The line of the PDF that has these words.
  const lineOn = (words) => main.until(`(async () => {
    if (!pdfEdit.on) return null;
    for (const page of pages()) {
      const line = (await blocksOn(page.pdfView)).flatMap((b) => b.lines).find((l) => l.text.includes(${JSON.stringify(words)}));
      if (line) { const r = page.getBoundingClientRect(), k = scaleOf(page); return { x: r.left + (line.x + line.w / 2) * k, y: r.top + (line.base - line.size * 0.3) * k, w: line.w * k, h: line.size * k }; }
    }
    return null;
  })()`, `${words} on the page`);

  // A PDF of six pages, each with its number as its text and in its width.
  async function sixPages() {
    const six = path.join(docs, 'six.pdf');
    const bytes = await main.js(`(async () => {
      const { PDFDocument, StandardFonts } = await import(NODE_MODULES + 'pdf-lib/dist/pdf-lib.esm.min.js');
      const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica);
      for (let i = 1; i <= 6; i++) doc.addPage([400 + i, 500]).drawText('Sheet ' + i, { x: 50, y: 400, font });
      return Array.from(await doc.save());
    })()`);
    fs.writeFileSync(six, Buffer.from(bytes));
    return six;
  }
  // In the Pages view: the picture of a page, by its number in the file, and the pages left and picked, in their order.
  const thumb = (n) => `document.querySelector('.page-thumb[data-index="${n - 1}"]')`;
  const drawn = () => main.until("document.querySelector('.page-thumb') && [...document.querySelectorAll('.page-thumb img')].every((i) => i.naturalWidth > 0)", 'a picture of each page');
  const openPages = async (p) => { await openAt(p); await toPages(); await drawn(); };
  const toPages = async () => { await main.click('#btn-edit'); await main.until('pdfEdit.on', 'the tools of a PDF'); await main.click('#btn-pages'); };
  const left = () => main.js("[...document.querySelectorAll('.page-thumb')].map((el) => Number(el.dataset.index) + 1)");
  const picked = () => main.js("[...document.querySelectorAll('.page-thumb[aria-selected=true]')].map((el) => Number(el.dataset.index) + 1)");
  const wordsOnPages = () => main.js('Promise.all(pages().map((p) => p.pdfView.page.getTextContent().then((t) => t.items.map((i) => i.str).join(""))))');

  // As an agent starts it: Paperview's exe, as plain Node.
  const agent = (name) => {
    const child = require('child_process').spawn(process.execPath, [path.join(app, 'src', 'agents', 'mcp.js'), '--cwd', docs], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', PAPERVIEW_LINK: path.join(userData, 'agents', 'link.json') }, stdio: ['pipe', 'pipe', 'ignore'] });
    const asked = new Map();
    let id = 0;
    require('readline').createInterface({ input: child.stdout }).on('line', (line) => { const m = JSON.parse(line); asked.get(m.id)?.(m.result || m.error); });
    const _meta = { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientInfo': { name }, 'io.modelcontextprotocol/clientCapabilities': {} };
    const send = (method, params = {}) => new Promise((resolve) => { asked.set(++id, resolve); child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params: { ...params, _meta } }) + '\n'); });
    return { call: async (tool, args = {}) => { const r = await send('tools/call', { name: tool, arguments: args }); return (r.isError ? 'ERROR ' : '') + r.content[0].text; }, end: () => child.kill() };
  };

  return {
    'a folder given at the start is listed': async () => {
      await main.until(row('report.docx'));
      assert(await main.js(row('people.csv')));
      assert.equal(await main.js(opened), 'docs', 'under its own name');
      assert.equal(await main.js(`${row('people.csv')}.getAttribute('aria-level')`), '2');
    },

    'every kind of file shows what is in it': async () => {
      for (const [name, text] of [['report.docx', 'Quarterly report'], ['paper.pdf', 'Page one of the paper'], ['deck.pptx', 'Opening slide'], ['book.xlsx', 'January'], ['people.csv', 'Taipei'], ['notes.txt', 'Second line'], ['readme.md', 'Reading list']]) {
        await open(name);
        await says(text);
      }
      await open('picture.png');
      await main.until("document.querySelector('#doc img')?.naturalWidth > 0", 'the picture');
    },

    'videos and music play, with the keyboard, and go on where they stopped': async () => {
      // Recorded here, so no video has to be kept with the tests.
      const record = (type) => main.js(`(async () => {
        const canvas = Object.assign(document.createElement('canvas'), { width: 320, height: 180 });
        const g = canvas.getContext('2d');
        const draw = setInterval(() => { g.fillStyle = 'hsl(' + (performance.now() / 10) % 360 + ' 60% 50%)'; g.fillRect(0, 0, 320, 180); }, 30);
        const r = new MediaRecorder(canvas.captureStream(30), { mimeType: '${type}' });
        const parts = [];
        r.ondataavailable = (e) => parts.push(e.data);
        r.start();
        await new Promise((done) => { r.onstop = done; setTimeout(() => r.stop(), 2500); });
        clearInterval(draw);
        const bytes = new Uint8Array(await new Blob(parts).arrayBuffer());
        let s = '';
        for (const b of bytes) s += String.fromCharCode(b);
        return btoa(s);
      })()`);
      // Windows' encoder sometimes gives nothing at all.
      const recorded = async (type) => { for (let n = 0; n < 3; n++) { const data = Buffer.from(await record(type), 'base64'); if (data.length > 1000) return data; } throw new Error('no recording as ' + type); };
      const [mp4, webm] = await Promise.all([recorded('video/mp4'), recorded('video/webm')]);
      fs.mkdirSync(path.join(docs, 'clips'));
      const put = (name, data) => fs.writeFileSync(path.join(docs, 'clips', name), data);
      put('clip.mp4', mp4);
      put('clip.srt', Buffer.from('\ufeff1\r\n00:00:00,000 --> 00:01:00,000\r\nGood morning\r\n', 'utf16le'));  // as some programs save them
      put('screen.webm', webm);
      put('damaged.mp4', 'no video in here');
      // A minute of silence: 8000 one-byte samples a second.
      const wav = Buffer.alloc(44 + 480000, 128);
      wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16);
      wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(8000, 28);
      wav.writeUInt16LE(1, 32); wav.writeUInt16LE(8, 34); wav.write('data', 36); wav.writeUInt32LE(480000, 40);
      put('long.wav', wav);
      await main.key('F5');

      try {
        const V = "document.querySelector('.pv-media video')";
        await open('clip.mp4');
        await main.until(`${V}.currentTime > 0.1 && ${V}.videoWidth === 320`, 'the video to play');
        assert.equal(await main.js('viewer.offsetWidth - viewer.clientWidth'), 0, 'it gets the whole width');
        await main.until(`${V}.textTracks[0]?.activeCues?.[0]?.text === 'Good morning'`, 'its subtitles');
        await main.key('c');
        assert.equal(await main.js(`${V}.textTracks[0].mode`), 'hidden');
        await main.key('c');
        await main.key('f');
        await main.until("document.fullscreenElement?.className.includes('pv-media')", 'full screen');
        await main.key('f');
        await main.until('!document.fullscreenElement');

        // A recording that doesn't say how long it is.
        await open('screen.webm');
        await main.until(`${V}.duration > 1 && ${V}.duration < 10`, 'the length of the recording');

        await open('long.wav');
        await main.until(`${V}.currentTime > 0`, 'the music to play');
        await main.key(' ');
        await main.until(`${V}.paused`);
        await main.js(`void (${V}.currentTime = 20)`);
        await main.key('ArrowRight');
        await main.key('ArrowRight');
        await main.key('ArrowLeft');
        await main.key('Ctrl+ArrowUp');
        await main.key('m');
        assert.deepEqual(await main.js(`[${V}.currentTime, ${V}.playbackRate, ${V}.muted]`), [25, 1.25, true]);
        await main.key('m');
        const volume = (n) => main.js(`(() => { const v = document.querySelector('.media-volume'); v.value = ${n}; v.dispatchEvent(new Event('input')); })()`);
        await volume(0);
        await main.key('m');
        assert.deepEqual(await main.js(`[${V}.muted, ${V}.volume]`), [false, 0.5], 'one press brings the sound back');
        await volume(1);
        await open('notes.txt');
        await open('long.wav');
        await main.until(`${V}.currentTime >= 25 && ${V}.currentTime < 30 && ${V}.playbackRate === 1.25`, 'the music to go on');

        await open('damaged.mp4');
        await says("Paperview can't play this file");
        await open('notes.txt');
      } finally {
        // Windows lets go of them only if the player has.
        fs.rmSync(path.join(docs, 'clips'), { recursive: true, maxRetries: 10, retryDelay: 100 });
        await main.key('F5');
        await main.until(`!${row('long.wav')}`, 'the list to be as it was');
      }
    },

    'a file that is one huge line opens in pieces cut between words, and copies as it is': async () => {
      const data = 'const all = ' + JSON.stringify({ note: 'a < b && c > "d"', list: Array.from({ length: 9000 }, (_, i) => [i, 'item ' + i + ' of them']) });
      fs.writeFileSync(path.join(docs, 'more', 'one line.js'), data);
      try {
        await main.js(`openPath(${JSON.stringify(path.join(docs, 'more', 'one line.js'))})`);
        await main.until("document.querySelectorAll('#doc .text-block').length > 10");
        assert(await main.js("[...document.querySelectorAll('#doc .text-block')].every((b) => b.textContent.length <= 8200)"), 'no piece is large');
        const cut = "[...document.querySelectorAll('#doc .text-block')].slice(0, -1).every((b) => b.textContent.endsWith(' '))";
        assert(await main.js(cut), 'no word is split');
        await main.until("document.querySelector('#doc .text-block:last-child .hljs-string')", 'the colours');
        assert(await main.js(cut), 'nor with the colours');
        const text = await main.js("(() => { const p = document.querySelector('#doc .pv-text pre'); const r = new Range(); r.selectNodeContents(p); getSelection().removeAllRanges(); getSelection().addRange(r); const d = new DataTransfer(); p.dispatchEvent(new ClipboardEvent('copy', { clipboardData: d, bubbles: true, cancelable: true })); getSelection().removeAllRanges(); return d.getData('text/plain'); })()");
        assert(text === data, 'the copy is the file');
        assert.equal(await main.js("findRanges('item 8999').length"), 1);
      } finally {
        await open('notes.txt');
        fs.rmSync(path.join(docs, 'more', 'one line.js'));
      }
    },

    'JSON on one line is laid out, and only a file that can be edited offers it': async () => {
      const small = path.join(docs, 'more', 'one line.json'), big = path.join(docs, 'more', 'big.json'), odd = path.join(docs, 'more', 'big.odd');
      const data = JSON.stringify({ name: 'Ada', tags: ['a', 'b'], big: 1.5, list: [{ id: 1, note: 'x'.repeat(90) }] });
      fs.writeFileSync(small, data);
      fs.writeFileSync(big, JSON.stringify(Array.from({ length: 30000 }, (_, i) => ({ id: i, text: 'number ' + i + ' ' + 'y'.repeat(80) }))));
      fs.writeFileSync(odd, 'a line of text\n'.repeat(150000));
      const show = (p) => main.js(`openPath(${JSON.stringify(p)})`);
      try {
        await show(small);
        assert.equal(await main.js("document.querySelector('#doc .pv-text pre').textContent"), JSON.stringify(JSON.parse(data), null, 2).replace(/\[\s+"a",\s+"b"\s+\]/, '["a", "b"]'));
        assert(await main.js(shown('btn-edit')));
        assert.equal(fs.readFileSync(small, 'utf8'), data, 'the file is as it was');
        await show(big);
        // Found at once, wherever it is, though most of the file has never been laid out.
        await main.key('Ctrl+f');
        await main.until("document.activeElement.id === 'find-input'");
        for (const n of [29999, 3, 15000, 29990]) {
          await main.js("document.getElementById('find-input').value = ''");
          const took = await main.js(`(() => { const t = performance.now(); document.getElementById('find-input').value = 'number ${n} '; runFind(); return performance.now() - t; })()`);
          assert(took < 1000, `finding took ${Math.round(took)} ms`);
          await wait(200);
          assert(await main.js("(() => { const b = finder.ranges[finder.index].getBoundingClientRect(), v = viewer.getBoundingClientRect(); return finder.ranges.length === 1 && b.height > 0 && b.top > v.top && b.bottom < v.bottom && document.elementFromPoint(b.left + 5, b.top + 5)?.closest('#doc .text-block') !== null; })()"), `number ${n} is in view`);
        }
        await main.key('Escape');
        assert(await main.js("document.querySelector('#doc .pv-text pre').textContent.endsWith('\\n  }\\n]')"), 'all of it shows');
        assert(!(await main.js(shown('btn-edit'))), 'too large to edit');
        assert(!(await main.js("document.querySelector('.text-cut')")));
        await show(odd);
        assert.equal(await main.js("document.querySelector('.pv-text').firstElementChild.textContent"), 'Only the first 2 MB of this file is shown.');
      } finally {
        await cleanUp(small, big, odd);
      }
    },

    'code shows as in an editor, and Edit starts where it was read': async () => {
      const js = path.join(docs, 'more', 'code.js');
      const lines = Array.from({ length: 900 }, (_, i) => (i % 5 ? `  const n${i + 1} = ${i + 1};` : `function f${i + 1}() {`));
      lines[9] = lines[879] = '\tcall("' + 'long '.repeat(60) + '");';
      fs.writeFileSync(js, lines.join('\n') + '\n');
      const code = "document.querySelector('#doc .pv-code')";
      // Where a line's number and its text are, from the top of the page.
      const at = (n) => main.js(`(() => {
        const blocks = [...document.querySelectorAll('#doc .text-block')], el = blocks.find((b) => b.dataset.n.split('\\n').includes('${n}'));
        const row = el.dataset.n.split('\\n').indexOf('${n}') * 20;
        const { text, range } = textUnder(el), i = text.indexOf('n${n} =');
        return [row, Math.round((range(i, i + 1).getBoundingClientRect().top - el.getBoundingClientRect().top) / 20) * 20, blocks.length];
      })()`);
      try {
        await main.js(`openPath(${JSON.stringify(js)})`);
        assert(await main.js(`${code}.scrollWidth > viewer.clientWidth && ${code}.offsetWidth >= viewer.clientWidth`), 'as wide as the window, and its longest line');
        assert.equal(await main.js("document.querySelector('#doc .text-block').dataset.n.slice(0, 6)"), '1\n2\n3\n');
        assert.equal(await main.js("[...document.querySelectorAll('#doc .text-block')].map((b) => b.dataset.n).join('').trim().split('\\n').at(-1)"), '900', 'the end of the last line has no number');
        assert.equal(await main.js("document.querySelector('#doc .pv-code pre').textContent"), lines.join('\n') + '\n', 'the numbers are not in the text');
        assert(await main.js("document.querySelectorAll('#doc .guide').length") > 10);
        for (const n of [12, 450, 898]) { const [number, text, blocks] = await at(n); assert.equal(number, text, `line ${n}`); assert(blocks > 1); }
        // Out of view, the last block takes the height the browser knows for it.
        const measured = "(() => { const b = [...document.querySelectorAll('#doc .text-block')].at(-1); b.style.contentVisibility = 'visible'; const { height } = getComputedStyle(b); b.style.contentVisibility = ''; return b.style.containIntrinsicHeight === height; })()";
        await main.until(measured, 'the heights out of view');
        await main.key('Alt+z');
        await main.until(measured, 'those of wrapped lines');
        await main.until(`${code}.classList.contains('wrapped') && viewer.scrollWidth <= viewer.clientWidth`, 'long lines wrapped');
        await main.until("document.querySelector('#doc .text-block').dataset.n.includes('10\\n\\n')", 'a wrapped line to keep one number');
        const [number, text] = await at(12);
        assert.equal(number, text, 'numbers stay beside their lines');
        await main.key('Alt+z');
        await main.until(`!${code}.classList.contains('wrapped')`);
        assert.equal(await main.js("(() => { let n = 0; ahead.files.set('aside', { view: { code: { wrap: () => n++ } } }); toggleCodeWrap(); toggleCodeWrap(); ahead.files.delete('aside'); return n; })()"), 2, 'files loaded ahead follow');

        // A click on a number marks its line.
        await main.js("(() => { const b = document.querySelector('#doc .text-block').getBoundingClientRect(); document.querySelector('#doc .text-block').dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: viewer.getBoundingClientRect().left + 12, clientY: b.top + 45 })); })()");
        assert.equal(await main.js("document.querySelector('.line-mark').style.top"), '40px');

        // The text is in the same place in the editor, at the line that was at the top.
        const place = (sel, top) => `(() => { const w = document.createTreeWalker(document.querySelector('${sel}'), NodeFilter.SHOW_TEXT); const r = new Range(); r.selectNodeContents(w.nextNode()); return Math.round(r.getBoundingClientRect().left - ${top}); })()`;
        const left = await main.js(place('.pv-code pre', 'viewer.getBoundingClientRect().left'));
        await main.js('void (viewer.scrollTop = 10 + 20 * 149)');
        await main.key('Ctrl+e');
        const editor = await pageAt(/editor\/index\.html/);
        await editor.until("document.querySelector('.cm-content')?.innerText.includes('n152 =')", 'the lines that were in view');
        assert.equal(await editor.js(place('.cm-line', 0)), left, 'the text stays where it was');
        await editor.until("/^Line 1(49|50|51),/.test(document.querySelector('.status').innerText)", 'the line that was at the top');
        await main.js('toggleEdit()');
        await main.until('!editActive()');
      } finally {
        await main.js("localStorage.removeItem('wrapCode')");
        await open('notes.txt');
        assert.equal(await main.js("Boolean(document.querySelector('#doc .pv-code')) || document.body.classList.contains('code-file')"), false, 'plain text stays a page');
        fs.rmSync(js);
        await main.js('rereadFolder()');
      }
    },

    'comments are in a panel, with marks and boxes on the file': async () => {
      const claude = agent('claude-code');
      const file = (name) => path.join(docs, name), reading = fs.readFileSync(file('readme.md'), 'utf8');
      const listed = (n) => main.until(`remarks.items.length === ${n} && remarks.items.every((i) => i.marks) && remarks.items.map((i) => ({ by: i.by.name, text: i.text, marks: i.marks.length }))`, `${n} comments`);
      const list = (...texts) => main.until(`panel.shown && [...document.querySelectorAll('.comment span span')].map((m) => m.textContent).join('|') === ${JSON.stringify(texts.join('|'))}`, `the list ${texts.join(' | ')}`);
      const settled = () => main.until("document.getAnimations().every((a) => a.playState !== 'running')", 'everything to stop moving');
      const row = (n) => `document.querySelectorAll('.comment > button:first-child')[${n}]`;
      const open_ = (text) => main.until(`remarks.items.find((i) => i.id === remarks.active)?.text === ${JSON.stringify(text)} && document.querySelector('.comment [aria-current="true"] span span')?.textContent === ${JSON.stringify(text)}`, `"${text}" to stand out`);
      const middle = (n) => main.js(`(({ left, top, width, height }) => ({ x: left + width / 2, y: top + height / 2 }))(remarks.items[${n}].marks[0].getBoundingClientRect())`);
      // Whether the open comment's mark is in view, and the panel is beside the file, not over it.
      const clear = "(() => { const m = remarks.items.find((i) => i.id === remarks.active)?.marks[0]?.getBoundingClientRect(), v = viewer.getBoundingClientRect(), p = panel.el.getBoundingClientRect(); return m && m.top >= v.top && m.bottom <= v.bottom && m.left >= v.left && m.right <= v.right && Math.abs(v.right - p.left) < 2; })()";
      try {
        await main.pressed('window.api.agentsSwitch(true)');

        // On words in a Word file, quoted with other spaces and another case. The panel comes up.
        await open('report.docx');
        assert.equal(await claude.call('comment', { comments: [{ path: 'report.docx', words: 'went  UP in the\nspring', text: 'By how much?' }, { path: 'report.docx', words: 'went down', text: 'Never said.' }] }),
          'The comment is in Paperview. Not added, because it isn\'t in the file: "went down". Quote the words exactly as they are in the file, and comment again.');
        assert.deepEqual(await listed(1), [{ by: 'Claude', text: 'By how much?', marks: 1 }]);
        await list('By how much?');
        await settled();
        assert.equal(await main.js("findRanges('By how much').length"), 0, 'it is not part of the file');
        const page = await main.js("(() => { const p = pages()[0].getBoundingClientRect(), v = viewer.getBoundingClientRect(); return [p.left - v.left, v.left + viewer.clientWidth - p.right]; })()");
        assert(page.every((n) => n >= 0) && Math.abs(page[0] - page[1]) < 2, `the page has the middle of its room: ${page}`);

        // A click on it goes to its place.
        await main.click(row(0));
        await open_('By how much?');
        await settled();
        await main.until(clear, 'its place in view, beside the panel');

        // A click on a mark finds its comment.
        await claude.call('comment', { comments: [{ path: 'report.docx', words: 'Quarterly report', text: 'Which quarter?' }] });
        await list('Which quarter?', 'By how much?');
        await settled();
        const mark = await middle(0);
        await main.drag(mark, mark);
        await open_('Which quarter?');
        assert(await main.js("remarks.items[0].marks[0].matches('.open')"));

        // Out of the way, and back. The marks stay.
        await main.key('Escape');
        await main.until("!panel.shown && panel.el.inert && docEl.querySelectorAll('.mark').length === 2", 'the panel to close');
        // A comment that's gone to while its panel is closed doesn't pull the file sideways, out of view.
        const beside = "document.getElementById('sidebar').getBoundingClientRect().right - document.getElementById('below').firstElementChild.getBoundingClientRect().left";
        await main.js("document.querySelector('.comment').scrollIntoView({ block: 'nearest' })");
        assert(Math.abs(await main.js(beside)) < 2, `the file starts beside the sidebar, not ${await main.js(beside)}px under it`);
        await main.click('#btn-notes');
        await list('Which quarter?', 'By how much?');
        await settled();
        await main.click("document.querySelector('.comment .icon')");
        await list('By how much?');

        // A box, from some words to later ones, around all of it.
        await claude.call('comment', { comments: [{ path: 'report.docx', words: 'Quarterly report', until: 'in the spring', box: true, text: 'All of this.' }] });
        await listed(2);
        const around = await main.js("(() => { const i = remarks.items.find((x) => x.text === 'All of this.'), b = i.marks[0].getBoundingClientRect(), t = textUnder(docEl), at = [...t.text.matchAll(/Quarterly report|in the spring/g)].map((m) => t.range(m.index, m.index + m[0].length).getBoundingClientRect()); return [i.marks.length, i.marks[0].matches('.area'), at.length >= 2 && at.slice(0, 2).every((r) => r.left >= b.left && r.right <= b.right && r.top >= b.top && r.bottom <= b.bottom)]; })()");
        assert.deepEqual(around, [1, true, true]);
        assert.match(await claude.call('comment', { comments: [{ path: 'report.docx', words: 'Quarterly report', until: 'the very end', box: true, text: 'x' }] }), /isn't in the file: "Quarterly report … the very end"/);
        // Without a comment, until the next click.
        await claude.call('show_file', { path: 'report.docx', words: 'Quarterly report', box: true });
        await main.until("docEl.querySelector('.marks.passing .mark.area')", 'a box alone');
        const spot = await main.js("(() => { const r = pages()[0].getBoundingClientRect(); return { x: r.left + 20, y: Math.min(r.bottom, innerHeight) - 60 }; })()");
        await main.drag(spot, spot);
        await main.until("!docEl.querySelector('.marks.passing')", 'it to go');

        // A page of a PDF, and the comments saved into it as notes any reader shows.
        assert.equal(await claude.call('show_file', { path: 'paper.pdf', words: 'the paper', page: 2, comment: 'Ends here.' }), `Paperview shows ${file('paper.pdf')}, page 2.`);
        await showing('paper.pdf');
        await listed(1);
        await open_('Ends here.');
        assert.equal(await main.js('pages().indexOf(remarks.items[0].boxes()[0].page)'), 1);
        await main.until(clear, 'the page it is on to come into view');
        assert(await main.js("(() => { const [i] = remarks.items; i.lost = true; updateTools(); const { hidden } = $('btn-comments-pdf'); i.lost = false; updateTools(); return hidden; })()"), 'a comment whose place is gone is not offered to save');
        await claude.call('comment', { comments: [{ path: 'paper.pdf', page: 1, text: 'One.' }, { path: 'paper.pdf', page: 1, box: true, text: 'Two.' }] });
        await listed(3);
        saveAs('paper noted.pdf');
        await more('#btn-comments-pdf');
        await showing('paper noted.pdf');
        await main.until("[...docEl.querySelectorAll('.pv-annot-tip')].some((t) => t.title === 'Ends here.')", 'the note in the PDF');
        const [one, two] = await main.js('pages()[0].pdfView.page.getAnnotations().then((l) => l.map((a) => [a.subtype, a.contentsObj.str, a.rect[1]]))');
        assert.deepEqual([one.slice(0, 2), two.slice(0, 2), one[2] - two[2] > 18], [['Text', 'One.'], ['Text', 'Two.'], true], 'those on a page as a whole under each other');
        assert.deepEqual(await main.js('pages()[1].pdfView.page.getAnnotations().then((l) => l.map((a) => [a.subtype, a.titleObj.str, a.contentsObj.str]))'), [['Highlight', 'Claude', 'Ends here.']]);

        // Cells, also on the sheet that doesn't show.
        await claude.call('comment', { comments: [{ path: 'book.xlsx', cell: 'B2', text: 'Up from last year.' }, { path: 'book.xlsx', cell: 'Income!B2', text: 'Before tax?' }] });
        await open('book.xlsx');
        assert.deepEqual((await listed(2)).map((c) => c.text), ['Up from last year.', 'Before tax?'], 'those on the other sheet too');
        await main.until("document.elementsFromPoint(...(({ left, top, width, height }) => [left + width / 2, top + height / 2])(remarks.items[0].marks[0].getBoundingClientRect())).find((e) => e.matches('td'))?.textContent === '1200'", 'the mark to be on its cell');
        await list('Up from last year.', 'Before tax?');
        await settled();
        await main.js('void (picks.from = picks.to = { r: 0, c: 0 }, drawPicks())');
        await main.click(row(1));
        await open_('Before tax?');
        await main.until("document.querySelector('.sheet-tabs [aria-selected=\"true\"]').textContent === 'Income' && remarks.items.find((i) => i.id === remarks.active)?.marks.length", 'the other sheet, and the cell');
        assert.equal(await main.js('pickedCells()'), null, 'what was picked is left on its own sheet');
        assert.deepEqual(await main.js("(async () => { const at = (words) => findPlace({ sheet: 'Income', words }, () => docText(state.view)), box = (p) => JSON.stringify(p.boxes()[0].rects); return [box(await at('5400')) === box(await findPlace({ cell: 'B2', sheet: 'Income' })), await at('Not there')]; })()"), [true, null], 'words on a sheet are on their cell');
        assert.match(await claude.call('comment', { comments: [{ path: 'book.xlsx', cell: 'much', text: 'x' }] }), /^ERROR much is not a cell/);

        // A part of a picture.
        await claude.call('comment', { comments: [{ path: 'picture.png', area: { x: 25, y: 25, width: 50, height: 25 }, text: 'Make this bigger' }] });
        await open('picture.png');
        await listed(1);
        const part = "(() => { const b = remarks.items[0].marks[0].getBoundingClientRect(), p = pages()[0].getBoundingClientRect(); return [(b.left - p.left) / p.width, (b.top - p.top) / p.height, b.width / p.width, b.height / p.height].map((n) => Math.round(n * 100)).join(); })()";
        assert.equal(await main.js(part), '25,25,50,25');
        await main.js('rotate(90)');
        await main.until(`state.rotation === 90 && ${part} === '50,25,25,50'`, 'the box to turn with the picture');

        // Slides and Markdown. A line of Markdown is the words it reads as.
        await claude.call('comment', { comments: [{ path: 'deck.pptx', words: 'Closing slide', text: 'Say thanks.' }, { path: 'readme.md', line: 3, text: 'Which ones?' }] });
        await open('deck.pptx');
        await listed(1);
        assert.equal(await main.js('pages().indexOf(remarks.items[0].boxes()[0].page)'), 1, 'on its slide');
        // A box on a slide that isn't drawn yet.
        assert.deepEqual(await main.js(`(async () => {
          ahead.input = performance.now() + 5000;
          await openPath(state.path, true);
          const page = pages()[4], before = page.textContent.includes('Fifth');
          await showPlace({ page: 5, area: { x: 25, y: 25, w: 50, h: 25 } });
          await state.view.ensureText();
          ahead.input = 0;
          return [before, page.textContent.includes('Fifth'), page.querySelectorAll('.passing .mark').length];
        })()`), [false, true, 1]);
        // Opened in a presentation, the file has its marks once that ends.
        await main.js('present()');
        await main.until('document.fullscreenElement');
        await main.js(`openPath(${JSON.stringify(file('readme.md'))})`);
        await main.js('drawComments()');
        await main.js('endPresent()');
        await main.until('!document.fullscreenElement');
        assert.equal((await listed(1))[0].marks, 1);
        // It moves with its line.
        fs.writeFileSync(file('readme.md'), 'Intro\n\nMore\n\n' + reading);
        await main.js('openPath(state.path, true)');
        await main.until("(() => { const m = remarks.items[0]?.marks?.[0]?.getBoundingClientRect(), t = textUnder(docEl), i = t.text.indexOf('Some '), r = t.range(i, i + 4).getBoundingClientRect(); return t.text.includes('More') && m && r.top >= m.top - 1 && r.bottom <= m.bottom + 1; })()", 'the same words to be marked');

        // Lines of text in a box.
        await claude.call('comment', { comments: [{ path: 'notes.txt', line: 1, end_line: 2, box: true, text: 'Both.' }] });
        await open('notes.txt');
        await listed(1);
        assert(await main.js("(() => { const m = remarks.items[0].marks[0], b = m.getBoundingClientRect(); return m.matches('.area') && Math.abs(b.height / state.zoom - 39) < 3 && b.left < textUnder(docEl).range(0, 1).getBoundingClientRect().left; })()"), 'around both lines');
      } finally {
        claude.end();
        for (const f of ['report.docx', 'paper.pdf', 'book.xlsx', 'picture.png', 'deck.pptx', 'readme.md', 'notes.txt']) await main.js(`(async () => { for (const c of await window.api.commentsOf(${JSON.stringify(file(f))})) await window.api.commentRemove(c.id); })()`);
        await main.pressed('window.api.agentsSwitch(false)');
        fs.rmSync(file('paper noted.pdf'), { force: true });
        await open('notes.txt');
        fs.writeFileSync(file('readme.md'), reading);
      }
    },

    'agents show files, see what is open, comment, and wait for a review': async () => {
      const code = path.join(repo, 'code', 'app.js'), plain = path.join(docs, 'more', 'plan.txt');
      fs.writeFileSync(plain, Array.from({ length: 12 }, (_, i) => `Step ${i + 1}`).join('\n') + '\n');
      const button = (says) => `[...document.querySelectorAll('#file-bar button')].find((b) => b.textContent.startsWith('${says}'))`;
      const claude = agent('claude-code'), other = agent('Tiny Bot');
      try {
        assert.match(await claude.call('whats_open'), /^ERROR Agents are switched off/, 'off to begin with');
        await main.click('#btn-more');
        await main.click('#btn-settings');
        await main.click('#set-agents');
        await main.until("document.getElementById('set-agents').getAttribute('aria-checked') === 'true'");
        await main.until("[...document.querySelectorAll('#agents-where [title]')].map((m) => m.title).join() === 'Claude Code on Windows,Codex on Windows,Pi on Windows' && document.getElementById('settings-note').textContent.startsWith('Restart')", 'the agents to be connected');
        const [{ dir: claudeDir }] = JSON.parse(process.env.PAPERVIEW_AGENTS), plugin = path.join(claudeDir, 'skills', 'paperview');
        assert.equal(JSON.parse(fs.readFileSync(path.join(plugin, '.mcp.json'), 'utf8')).mcpServers.paperview.env.ELECTRON_RUN_AS_NODE, '1');
        await main.key('Escape');
        await main.until("!document.querySelector('dialog[open]')");

        // Showing a file, with a comment.
        assert.equal(await claude.call('show_file', { path: 'more/plan.txt', line: 3, comment: 'Is this <b>needed</b>?' }), `Paperview shows ${plain}:3.`);
        await showing('plan.txt');
        await main.until("remarks.items.length === 1 && remarks.items[0].marks?.length", 'its comment');
        assert.equal(await main.until("panel.shown && document.querySelector('.comment span span')?.textContent", 'it to open'), 'Is this <b>needed</b>?', 'as text, not as markup');
        const under = "(() => { const m = remarks.items[0].marks[0].getBoundingClientRect(), t = textUnder(docEl), i = t.text.indexOf('Step 3'), r = t.range(i, i + 6).getBoundingClientRect(); return r.top >= m.top - 1 && r.bottom <= m.bottom + 1 && m.height < 30; })()";
        assert(await main.js(under), 'its line is marked');
        assert.equal(await main.js("getComputedStyle(document.querySelector('.comment .agent-mark i')).backgroundColor"), 'rgb(217, 119, 87)');
        assert.equal(await main.js("findRanges('needed').length"), 0, 'it is not part of the file');
        assert.match(await claude.call('show_file', { path: 'nothing.txt' }), /^ERROR There is no file at/);

        // One that can't be opened isn't said to show, and its comment doesn't stay.
        const broken = path.join(docs, 'more', 'broken.pdf');
        fs.writeFileSync(broken, 'Not a PDF');
        assert.match(await claude.call('show_file', { path: 'more/broken.pdf', page: 1, comment: 'Here.' }), /^ERROR Paperview could not open this file/);
        forgive();
        assert.deepEqual(await main.js(`window.api.commentsOf(${JSON.stringify(broken)})`), []);
        fs.rmSync(broken);

        // It moves with its line.
        fs.writeFileSync(plain, 'New first step\n' + fs.readFileSync(plain, 'utf8'));
        await main.until("docEl.querySelector('.text-block')?.textContent.startsWith('New first')", 'the file as it is now');
        await main.until(`remarks.items[0]?.line === 4 && remarks.items[0].marks?.length && ${under}`, 'the same words to be marked');

        // A file shown from elsewhere is all of that place the page may read, and it can't switch agents on or off by itself.
        const away = path.join(userData, '..', 'shown from here');
        fs.mkdirSync(away, { recursive: true });
        fs.writeFileSync(path.join(away, 'shown.txt'), 'This one');
        fs.writeFileSync(path.join(away, 'secret.txt'), 'Not this one');
        const reads = (name) => main.js(`window.api.readFile(${JSON.stringify(path.join(away, name))}).then(() => true, () => false)`);
        assert.equal(await reads('shown.txt'), false);
        await claude.call('show_file', { path: path.join(away, 'shown.txt') });
        await showing('shown.txt');
        assert.deepEqual([await reads('shown.txt'), await reads('secret.txt'), await main.js(`window.api.listFolder(${JSON.stringify(away)})`)], [true, false, null]);
        await wait(1600);
        assert.equal((await main.js('window.api.agentsSwitch(false)')).on, true, 'not without a click');
        await claude.call('show_file', { path: 'more/plan.txt' });
        await showing('plan.txt');

        // What is open, and what's selected.
        await main.js("(() => { const w = document.createTreeWalker(docEl.querySelector('pre'), NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode()) && !n.data.includes('Step 7')); const r = new Range(); r.setStart(n, n.data.indexOf('Step 7')); r.setEnd(n, n.data.indexOf('Step 8') + 6); getSelection().removeAllRanges(); getSelection().addRange(r); })()");
        const seen = await claude.call('whats_open');
        for (const part of [`Open: ${plain}`, 'Selected:8-9, from the file:', 'Step 7\nStep 8']) assert(seen.includes(part), `${part} in ${seen}`);

        // Several files, listed in the panel with what the agent says: each beside what it was. The sidebar stays.
        const cardFiles = "[...document.querySelectorAll('.show')].map((c) => [...c.querySelectorAll('li span')].map((e) => e.textContent).join('+')).join()";
        assert.match(await claude.call('show_files', { message: 'Changed one `number`.', files: [code, plain], comments: [{ path: code, words: 'n30', text: 'Was 30.' }] }), /^Paperview shows the 2 files/);
        await main.until(`panel.shown && ${cardFiles} === 'app.js+plan.txt' && document.querySelector('.show p code').textContent === 'number'`, 'the list');
        await main.until("state.view?.changes && docEl.querySelector('.mark')?.closest('.line').dataset.n === '30'", 'the changed line to be marked, beside what it was');
        assert.equal((await main.js(`window.api.commentsOf(${JSON.stringify(code)})`))[0].anchor.words, 'n30', 'it still knows its words');
        await main.click("document.querySelectorAll('.show li button')[1]");
        await showing('plan.txt');
        assert.equal(await main.js("document.querySelectorAll('.show .looked').length"), 2, 'ticks beside those looked at');
        await main.click('.show header button');
        await main.until("!document.querySelector('.show')", 'the list to go');

        // Over what the user is reading, nothing opens: it waits in the panel.
        await openAt(code);
        await main.js('showPanel(false, true)');
        const paperview = require('electron').BrowserWindow.getAllWindows()[0], focused = paperview.isFocused;
        paperview.isFocused = () => true;
        try {
          assert.match(await claude.call('show_file', { path: 'more/plan.txt', line: 3 }), /^Paperview offers the file/);
          assert.match(await other.call('show_file', { path: 'notes.txt' }), /^Paperview offers the file/);
        } finally { paperview.isFocused = focused; }
        assert.equal(await main.js('state.path'), code);
        assert(await main.js("$('btn-notes').matches('.fresh') && !panel.shown"), 'the button says so');
        await main.click('#btn-notes');
        await main.until(`${cardFiles} === 'notes.txt,plan.txt'`, 'both, the last one first');
        await main.click('.show li button');
        await showing('notes.txt');
        await main.js('for (const x of [...shows.list]) endShow(x)');
        await main.until('!panel.shown', 'the panel to go when it holds nothing');

        // Beside another file, the open one is still what is open.
        await openAt(code);
        await main.js(`compareWith(${JSON.stringify(plain)})`);
        assert.equal(await claude.call('whats_open'), `Open: ${code}`);
        await main.js('closeCompare()');

        await main.pressed('window.api.agentsSwitch(false)');
        assert(!fs.existsSync(path.join(userData, 'agents', 'link.json')));
        assert(!fs.existsSync(plugin), 'nothing of it stays in Claude Code');
        assert.match(await claude.call('whats_open'), /^ERROR (Paperview was closed|Agents are switched off)/);
      } finally {
        claude.end();
        other.end();
        await main.js('(async () => { for (const c of await window.api.commentsOf(' + JSON.stringify(plain) + ')) await window.api.commentRemove(c.id); })()');
        await goTo(docs);
        await cleanUp(plain);
      }
    },

    'zips, emails and iPhone photos open, and what is in them': async () => {
      const dir = path.join(docs, 'holders');
      fs.cpSync(path.join(docs, '..', 'holders'), dir, { recursive: true });
      const item = (name) => `[...document.querySelectorAll(':is(.pv-zip, .pv-mail) li button')].find((b) => b.children[1].textContent === '${name}')`;
      const crumbs = () => main.js("[...document.getElementById('cards-path').children].map((el) => el.textContent).join(' ')");
      try {
        await main.js('rereadFolder()');
        await open('photo.heic');
        await main.until("docEl.querySelector('.pv-image') && pages()[0].offsetWidth === 64", 'the photo');
        assert(await main.js("(() => { const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d'); g.drawImage(docEl.querySelector('img, canvas'), 0, 0, 1, 1); return g.getImageData(0, 0, 1, 1).data[3] === 255; })()"), 'drawn');

        await open('pack.zip');
        await main.until("document.querySelectorAll('.pv-zip li').length === 3", 'what is in it');
        await main.click(item('notes.txt'));
        await showing('notes.txt');
        await says('Inside the zip');
        assert.equal(await crumbs(), 'pack.zip › notes.txt');
        assert(await main.js("document.getElementById('btn-edit').hidden"), 'a copy that goes is not for editing');
        const copy = await main.js('state.path');
        await main.click("document.querySelector('#cards-path button')");
        await showing('pack.zip');
        await main.click(item('outside.txt'));
        await showing('outside.txt');
        assert.equal(path.dirname(path.dirname(await main.js('state.path'))), path.dirname(path.dirname(copy)), 'a name cannot lead out of there');
        await main.key('Alt+ArrowUp');
        await showing('pack.zip');

        // An email in the zip, and a file in the email.
        await main.click(item('letter.eml'));
        await showing('letter.eml');
        await says('Meet at noon');
        const mail = await main.js(`(() => { const body = document.querySelector('.mail-body'), page = document.querySelector('.mail-frame').getBoundingClientRect(), over = [...body.querySelectorAll('div')].find((d) => d.textContent === 'Over it all').getBoundingClientRect(); return {
          hacked: window.hacked, colour: getComputedStyle(body.querySelector('p')).color, sidebar: document.getElementById('sidebar').offsetWidth > 0 && document.querySelector('.toolbar').offsetHeight > 0,
          left: body.querySelectorAll('script, iframe, form, input, img').length, inside: over.top >= page.top - 1 && over.bottom <= page.bottom + 1 && over.left >= page.left - 1,
          head: [...document.querySelectorAll('.pv-mail header > *')].map((el) => el.textContent) }; })()`);
        assert.deepEqual([mail.hacked, mail.colour, mail.sidebar, mail.left, mail.inside], [undefined, 'rgb(1, 2, 3)', true, 0, true]);
        assert(await main.js("(() => { const h = document.querySelector('.pv-mail h1').getBoundingClientRect(); return document.elementFromPoint(h.left + 5, h.top + 5) === document.querySelector('.pv-mail h1'); })()"), 'nor who it is from');
        assert.deepEqual(mail.head.slice(0, 3), ['The plan', 'Lin <lin@example.com>', 'To Ada <ada@example.com>']);
        saveAs('letter.pdf');
        await main.js('exportPdf()');
        await openAt(path.join(docs, 'letter.pdf'));
        assert.equal(await main.js('pages().length'), 1, 'on one sheet of paper');
        await main.key('Alt+ArrowLeft');
        await showing('letter.eml');
        await main.click(item('list.txt'));
        await showing('list.txt');
        await says('Bread');
        assert.equal(await crumbs(), 'letter.eml › list.txt');
        await wait(1600);
        assert.equal(await main.js("window.api.mailOpen('page.html', new Uint8Array([1])).then(() => 'made', () => 'refused')"), 'refused', 'not without a click');
        // Taken over, the page still can't put a copy among the user's files, or theirs among the copies, which go.
        const mine = path.join(docs, 'notes.txt'), refused = (code) => main.pressed(`window.api.${code}.then((r) => (Array.isArray(r) && r[0]?.error ? 'refused' : 'allowed'), () => 'refused')`);
        assert.equal(await refused(`moveFiles([state.path], ${JSON.stringify(docs)})`), 'refused');
        assert.equal(await refused(`moveFiles([${JSON.stringify(mine)}], dirName(state.path))`), 'refused');
        const { leadsInside, holdsCopies } = require(path.join(app, 'src/inside/main.js'));
        const all = path.dirname(path.dirname(copy)), temp = path.dirname(all);
        assert.deepEqual(await Promise.all([copy, copy.toLowerCase(), all, mine, temp].map(leadsInside)), [true, true, true, false, false], 'however it is written');
        assert.deepEqual(await Promise.all([all, temp, path.join(all, 'new'), mine, docs].map(holdsCopies)), [true, true, true, false, false], 'nor move the folder of the copies');
        assert.equal(await main.pressed(`window.api.moveFiles([${JSON.stringify(docs + '\\holders\\..')}], ${JSON.stringify(docs)}).then((r) => r[0].error)`), 'Paperview can only open files in folders you opened.');
        assert.equal(await refused("renameFile(state.path, 'other.txt')"), 'refused');
        assert(fs.existsSync(mine));
        const web = await main.pressed("window.api.mailOpen('page.html', new TextEncoder().encode('<script></script>'))");
        assert.equal(await main.pressed(`window.api.openDefault(${JSON.stringify(web)}).then(() => 'opened', plainError)`), 'Pages from an email or a zip only open in Paperview.', 'its scripts would reach the internet there');
        assert.equal(await main.js(`window.api.webOpen(${JSON.stringify(web)}).then(() => window.api.webAllow(${JSON.stringify(web)})).finally(() => window.api.webClose())`), false, 'nor here');
        assert.match(fs.readFileSync(await main.js('state.path') + ':Zone.Identifier', 'utf8'), /ZoneId=3/, 'marked as from the internet');
        assert.deepEqual(forgive().filter((e) => !e.includes('inline event handler violates')), [], 'only the script in the email was stopped');
        fs.writeFileSync(path.join(dir, 'bad.zip'), 'not a zip');
        await main.js(`openPath(${JSON.stringify(path.join(dir, 'bad.zip'))})`);
        await main.until("docEl.querySelector('.pv-cannot h2')?.textContent === 'This zip file can\\'t be opened'", 'what is wrong with it');
        forgive();
        // The copies go, though they're only to read: those of a crash at the next start, the rest on closing.
        const { clear, clearOld } = require(path.join(app, 'src/inside/main.js'));
        assert.throws(() => fs.writeFileSync(copy, 'x'), 'only to read');
        await clearOld();
        assert.deepEqual(fs.readdirSync(all), []);
        await main.pressed("window.api.mailOpen('last.txt', new Uint8Array([1]))");
        const began = Date.now();
        clear();
        assert(!fs.existsSync(all) && Date.now() - began < 500, 'at once');
      } finally {
        await cleanUp(dir, path.join(docs, 'letter.pdf'));
      }
    },

    'cells can be picked, added up, narrowed to, read as a row and followed to where they come from': async () => {
      const dir = path.join(docs, 'cells');
      fs.cpSync(path.join(docs, '..', 'cells'), dir, { recursive: true });
      const said = (text) => main.until(`document.getElementById('sheet-says').textContent.replaceAll('\\u00a0', ' ').includes(${JSON.stringify(text)})`, `"${text}" in the bar`);
      // The cell with this address, as the file has it.
      const cell = (ref) => `(() => { const [, l, n] = /([A-Z]+)(\\d+)/.exec('${ref}'); const tr = [...document.querySelectorAll('.sheet-rows tr')].find((t) => t.firstChild.textContent === n); return tr?.children[l.charCodeAt(0) - 64]; })()`;
      const at = (ref) => main.js(`(() => { const r = ${cell(ref)}.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
      const button = (text) => `[...document.querySelectorAll('#sheet-says button')].find((b) => b.textContent === '${text}')`;
      const rows = () => main.js("state.view.sheets.grid().lastRow");
      try {
        await main.js('rereadFolder()');
        await open('cabins.xlsx');
        await main.js("pickSheet('Bookings')");
        await main.until("state.view.sheets.grid()?.lastRow === 150", 'the bookings');

        // One cell, and a double-click on it.
        await main.click(cell('C4'));
        await said('Only Harbour');
        assert.equal(await main.js("document.querySelectorAll('.lit.one').length"), 1);
        await main.click(button('Only Harbour'));
        await main.until("document.getElementById('sheet-tags').textContent.trim() === 'CabinHarbour' && state.view.sheets.grid()?.lastRow === 50", 'only those rows');
        await said('50 of 150 rows');
        assert.equal(await main.js("[...document.querySelectorAll('.sheet-rows tr')][2].firstChild.textContent"), '7', 'with their own numbers');
        const open_ = await main.js("[...document.querySelectorAll('.sheet-rows tr')].find((t) => t.children[6].textContent === 'Open').firstChild.textContent");
        await main.click(cell('F' + open_), 0, 2);
        await main.until("document.querySelectorAll('#sheet-tags button').length === 2", 'the second value too');
        assert(await rows() < 50);
        await main.key('Escape');
        await main.until("document.querySelectorAll('#sheet-tags button').length === 1 && state.view.sheets.grid()?.lastRow === 50", 'Esc to take the last back');
        await main.click('#sheet-tags button');
        await main.until("document.getElementById('sheet-tags').hidden && state.view.sheets.grid()?.lastRow === 150", 'every row again');

        // Several, added up and copied.
        await main.drag(await at('E2'), await at('E4'));
        const E = await main.js("[2, 3, 4].map((n) => [...document.querySelectorAll('.sheet-rows tr')].find((t) => t.firstChild.textContent === String(n)).children[5].textContent)");
        await said('Sum ' + E.reduce((n, t) => n + Number(t.replace(',', '')), 0).toLocaleString('en-US'));
        await said('Count 3');
        const copied = await main.js("(() => { const d = new DataTransfer(), e = new ClipboardEvent('copy', { clipboardData: d, bubbles: true, cancelable: true }); document.dispatchEvent(e); return [d.getData('text/plain'), d.getData('text/html'), e.defaultPrevented]; })()");
        assert.deepEqual([copied[0], copied[2]], [E.join('\r\n'), true]);
        assert(copied[1].startsWith('<table><tr><td>'));
        assert.equal(await main.js('getSelection().toString()'), '', 'not the text in them');

        // A row at the side, and the next one.
        await main.click("[...document.querySelectorAll('.sheet-rows th')].find((t) => t.textContent === '4')");
        await main.until("document.getElementById('row-title').textContent === 'Leo Brandt'", 'the row');
        assert(await main.js("[...document.querySelectorAll('#row-values > *')].map((el) => el.textContent).join('|').includes('Notes|Two dogs')"));
        await main.key('ArrowDown');
        await main.until("document.getElementById('row-title').textContent === 'Ada Weiss'", 'the next row');
        await main.key('Escape');
        await main.until("!document.getElementById('below').classList.contains('side-on')");

        // Where a number comes from: cells above it, a sheet, some rows of one, and one only the formula says.
        await main.js("pickSheet('Overview')");
        await main.until("state.view.sheets.grid()?.lastRow === 6", 'the totals');
        await main.click(cell('C5'), 0, 2);
        await said('Adds up C2 to C4');
        assert.equal(await main.js("document.querySelectorAll('.lit.source').length"), 1);
        await main.click(cell('C7'), 0, 2);
        await said('= ROUND(C5*2,2)');
        const total = await main.js(`${cell('C6')}.textContent`);
        await main.click(cell('C6'));
        await main.click(button('Where from?'));
        await said('Adds up Price in Bookings where Status is Open');
        await main.click(button('Show them'));
        await main.until("document.getElementById('sheet-tags').textContent.trim() === 'StatusOpen' && state.view.sheets.shown() === 1", 'those rows');
        await said('Sum ' + total);
        assert.equal(await rows(), 30);

        // An agent sees what's picked, and the menu has the same.
        await main.click(cell('C2'), 0, 1, 'right');
        await main.until("!document.getElementById('page-menu').hidden && [...document.querySelectorAll('#page-menu button')].map((b) => b.textContent).join() === 'Only Lakeside,Read this row,Copy'", 'the menu');
        await main.key('Escape');
        assert.deepEqual(await main.js('pickedCells()'), { cell: 'C2', sheet: 'Bookings', text: 'Lakeside' });
      } finally {
        await cleanUp(dir);
      }
    },

    'the keyboard goes from cell to cell in a spreadsheet': async () => {
      const dir = path.join(docs, 'cells');
      fs.cpSync(path.join(docs, '..', 'cells'), dir, { recursive: true });
      const at = async (cell, how) => {
        assert.equal(await main.js('pickedCells()?.cell'), cell, how);
        await wait(60);
        assert(await main.js(`(() => { const r = cellRect(gridNow(), picks.to), room = roomFor(picks.to.r); return r.top >= room.top - 2 && r.bottom <= room.bottom + 2; })()`), `${cell} is in view`);
      };
      const press = async (...keys) => { for (const k of keys) await main.key(k); };
      try {
        await main.js('rereadFolder()');
        await open('cabins.xlsx');
        await main.js("pickSheet('Bookings')");
        await main.until("state.view.sheets.grid()?.lastRow === 150", 'the bookings');
        await main.js('document.activeElement.blur()');
        await press('ArrowDown');
        await at('A1', 'the first press picks the first cell');
        await press('ArrowDown', 'ArrowDown', 'ArrowRight');
        await at('B3');
        await press('Ctrl+ArrowDown');
        await at('B151', 'the last filled one');
        await press('ArrowDown');
        await at('B151', 'and no further');
        await press('Home');
        await at('A151');
        await press('End');
        await at('F151', 'the last that is filled in its row');
        await press('Ctrl+Home');
        await at('A1', 'Ctrl+Home');
        assert.equal(await main.js('viewer.scrollTop'), 0);
        await press('PageDown');
        const down = Number((await main.js('pickedCells().cell')).slice(1));
        assert(down > 5 && down < 80, `a screen down is row ${down}`);
        await at('A' + down);
        await press('PageUp');
        await at('A1', 'and back');
        await press('ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowDown', 'Shift+ArrowDown', 'Shift+ArrowDown');
        await at('E2:E4', 'with Shift, those on the way');
        await main.until("$('sheet-says').textContent.startsWith('Sum')", 'their sum');
        await press('Tab');
        await at('F4');
        await press('Escape');
        assert.equal(await main.js('pickedCells()'), null);

        // From the file list, a click on a cell takes the keyboard along.
        await main.js("document.querySelector('#doc-list li').focus()");
        await main.click("[...document.querySelectorAll('.sheet-rows td')][8]");
        const was = await main.js('state.path');
        await press('ArrowDown');
        assert.deepEqual([await main.js('state.path'), await main.js('picks.to.r - gridNow().firstRow')], [was, 2]);
      } finally {
        await cleanUp(dir);
      }
    },

    'what moves after a click is there at once for a key, and ends where it belongs': async () => {
      const six = await sixPages(), moving = (of) => main.js(`(() => { getComputedStyle(document.body).color; return document.getAnimations().filter((a) => ${of}).length; })()`);
      const over = (what) => main.until("document.getAnimations().every((a) => a.playState !== 'running' || a.effect.getTiming().iterations === Infinity)", what);
      const settings = "a.effect.target.id === 'settings-dialog'";
      try {
        // Windows and menus.
        await open('paper.pdf');
        await main.key('Ctrl+,');
        await main.until("$('settings-dialog').open");
        assert.equal(await moving(settings), 0, 'opened with a key');
        await main.key('Escape');
        await main.click('#btn-more');
        assert(await moving("a.effect.target.id === 'more-menu'") > 0, 'the menu grows');
        await over('the menu to be there');
        await main.click('#btn-settings');
        await main.until("$('settings-dialog').open");
        assert(await moving(settings) > 0, 'opened with a click');
        await main.key('Escape');

        // A message goes, also when another takes its place while it does.
        await main.js("toast('One', 30)");
        await main.until("$('toast').hidden && getComputedStyle($('toast')).display !== 'none'", 'the message on its way out');
        await main.js("toast('Two', 200)");
        assert.equal(await main.js("getComputedStyle($('toast')).display + $('toast').textContent"), 'blockTwo');
        await main.until("getComputedStyle($('toast')).display === 'none'", 'the message to be gone');

        // A picture turns into the place it has without that.
        await open('picture.png');
        await main.click('#btn-turn');
        await main.until("state.rotation === 90 && document.getAnimations().some((a) => a.effect.target === pages()[0])", 'the picture turning');
        await over('the picture turned');
        const box = () => main.js("(() => { const r = pages()[0].getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join(); })()"), turned = await box();
        await main.js('fit()');
        assert.equal(await box(), turned);
        await main.js('rotate(-90)');
        await openAt(path.join(docs, 'aloud', 'long.pdf'));
        await main.until("docEl.querySelector('.pv-pdf-page > canvas[style]')", 'its first page');
        await main.click('#btn-more');
        await main.click('#btn-turn-pdf');
        await main.until("docEl.querySelector('canvas.turning')", 'the page turning, with what was on it');
        await main.until("!document.querySelector('.turning') && docEl.querySelector('.pv-pdf-page > canvas[style]')", 'only the page drawn again');
        await main.js('rotate(-90)');

        // Pages, and once more before they're there.
        await openPages(six);
        await main.click(thumb(2));
        await main.click('#pages-delete');
        assert(await moving("a.id === 'glide'") >= 3, 'the pages after it');
        await main.click('#pages-undo');
        await over('the pages to be there');
        assert.deepEqual(await left(), [1, 2, 3, 4, 5, 6]);
        for (let i = 0; i < 4; i++) await main.click('#pages-right');
        await over('it to be turned');
        assert(await main.js(`Math.abs(new DOMMatrix(getComputedStyle(${thumb(2)}.querySelector('img')).transform).a - 1) < 0.001`), 'upright again');
        await main.click('#pages-undo');
        await main.click('#pages-undo');
        await main.click('#pages-undo');
        await main.click('#pages-undo');
      } finally {
        await main.js('endPages()');
        await cleanUp(six);
      }
    },

    'files keep their own fonts, and one that is not here gets the nearest': async () => {
      const dir = path.join(docs, 'fonts');
      fs.cpSync(path.join(docs, '..', 'fonts'), dir, { recursive: true });
      const wide = (font) => main.js(`(() => { const c = document.createElement('canvas').getContext('2d'); c.font = '40px ' + ${JSON.stringify(font)}; return c.measureText('Quarterly report').width; })()`);
      try {
        await main.js('rereadFolder()');
        await open('georgia.xlsx');
        await main.until("getComputedStyle(document.querySelector('.sheet-rows td')).fontFamily.startsWith('Georgia')", 'the font of the sheet');
        await open('nowhere.docx');
        await says('Quarterly report');
        assert(await main.js("fontsUnder(docEl).has('Nowhere Sans')"), 'it is still the one the file asks for');
        assert.equal(await wide('"Nowhere Sans"'), await wide('"Segoe UI"'), 'drawn in the nearest one');
        await main.key('Ctrl+i');
        await main.until("$('info-panel').innerText.includes('Nowhere Sans (shown in Segoe UI)')", 'which Details says');
        await main.key('Ctrl+i');
      } finally {
        await cleanUp(dir);
      }
    },

    'earlier versions of a file are kept once history is on, and one can be restored': async () => {
      const file = path.join(docs, 'letter.md'), put = async (text) => { fs.writeFileSync(file, text); await main.until(`docEl.innerText.includes(${JSON.stringify(text.trim())})`, text); };
      const item = "document.getElementById('btn-history')", dir = path.join(userData, 'history');
      fs.writeFileSync(file, 'First draft\n');
      try {
        await main.js('rereadFolder()');
        await open('letter.md');
        assert(await main.js(`${item}.hidden`), 'off to begin with');
        await main.key('Ctrl+,');
        await main.until("document.getElementById('settings-dialog').open && document.getElementById('set-history').getAttribute('aria-checked') === 'false'");
        assert(!fs.existsSync(dir));
        const updates = (on) => main.until(`document.getElementById('set-updates').getAttribute('aria-checked') === '${on}' && !document.getElementById('set-updates').ariaBusy`, `automatic updates to be ${on}`);
        await updates(false);
        await main.click('#set-updates');
        await updates(true);
        assert(await main.js('window.api.updatesByItself()'));
        await main.click('#set-updates');
        await updates(false);
        const high = await main.js("document.getElementById('settings-dialog').offsetHeight");
        await main.click('#set-history');
        await main.until("document.getElementById('settings-note').textContent.startsWith('Paperview keeps')");
        assert.equal(await main.js("document.getElementById('settings-dialog').offsetHeight"), high, 'nothing moves for the note');
        await main.click("document.querySelector('#set-theme [data-theme=dark]')");
        await main.until("matchMedia('(prefers-color-scheme: dark)').matches && window.api.getTheme().then((t) => t === 'dark')", 'dark');
        await main.click("document.querySelector('#set-theme [data-theme=system]')");
        await main.key('Escape');
        await open('notes.txt');
        await open('letter.md');
        await wait(300);
        await put('Second draft\n');
        await wait(300);
        await put('Third draft\n');
        await more('#btn-history');
        await main.until("compare?.version && compare.hunks.length === 1", 'the version before');
        assert.deepEqual(await main.js("[document.getElementById('history-pick').options.length, compare.hunks[0].del[0].word, compare.hunks[0].ins[0].word]"), [2, 'Second', 'Third']);
        assert.match(await main.js("document.getElementById('history-pick').selectedOptions[0].textContent"), /^Today \d\d?:\d\d/);
        await main.js("(() => { const pick = document.getElementById('history-pick'); pick.selectedIndex = 1; pick.dispatchEvent(new Event('change')); })()");
        await main.until("compare?.version && compare.hunks[0]?.del[0].word === 'First'", 'the one picked');
        await main.click('#history-restore');
        await main.until("!compare && docEl.innerText.includes('First draft')", 'the file as it was');
        assert.equal(fs.readFileSync(file, 'utf8'), 'First draft\n');
        await more('#btn-history');
        await main.until("compare?.hunks[0]?.del[0].word === 'Third'", 'the one it replaced');

        // Without a click, a page can't put anything back.
        await wait(1600);
        assert.equal(await main.js("window.api.historyRestore(state.path, compare.version).then(() => 'allowed', () => 'refused')"), 'refused');
        agreeOnce();
        await main.click('#history-forget');
        await main.until('!compare', 'the comparison to end');
        assert.equal((await main.js(`window.api.historyList(${JSON.stringify(file)})`)).length, 0);
        await more('#btn-settings');
        agreeOnce();
        await main.click('#set-history');
        await main.until("document.getElementById('set-history').getAttribute('aria-checked') === 'false' && !document.getElementById('set-history').ariaBusy");
        await main.key('Escape');
        assert(!fs.existsSync(dir), 'nothing of it stays');
      } finally {
        await cleanUp(file);
      }
    },

    'quick look shows the file picked in File Explorer, and reads nothing else': async () => {
      const { BrowserWindow } = require('electron');
      const window = () => BrowserWindow.getAllWindows().find((w) => w.isAlwaysOnTop());
      const heard = [];
      let program;
      try {
        await main.until("document.querySelector('#doc-list li') && listDone()", 'the start to be over');
        await more('#btn-settings');
        await main.until("document.getElementById('set-look').getAttribute('aria-checked') === 'false'");
        await main.click('#set-look');
        await main.until("document.getElementById('settings-note').textContent.startsWith('Press Space')");
        await main.key('Escape');
        // As build/look/look.cs does.
        const link = path.join(userData, 'quick-look', 'look.json');
        const connect = async () => {
          for (let i = 0; i < 100 && !fs.existsSync(link); i++) await wait(20);
          program = require('net').connect('\\\\.\\pipe\\' + fs.readFileSync(link, 'utf8'));
          require('readline').createInterface({ input: program }).on('line', (line) => heard.push(line));
        };
        await connect();
        const show = (name) => program.write(`show\t${path.join(docs, name)}\n`);
        show('report.docx');
        for (let i = 0; i < 200 && !window()?.isVisible(); i++) await wait(20);
        assert.equal(heard[0], String(process.pid));
        assert(!window().shown && !window().isFocused(), 'the keyboard stays where it was');
        const look = new main.constructor(window().webContents);
        const shows = (name, text) => look.until(`$('look-name').textContent === '${name}' && docEl.innerText.includes(${JSON.stringify(text)})`, `${name} in quick look`);
        await shows('report.docx', 'Quarterly report');
        const upright = window().getBounds();
        assert(upright.height > upright.width, 'as tall as its page');
        assert.equal(await look.js("[...document.querySelectorAll('button, input, a')].filter((b) => b.offsetParent && b.closest('#sidebar, .toolbar')).length"), 0, 'only the file');
        for (const [name, text] of [['paper.pdf', 'Page one'], ['deck.pptx', 'Opening slide'], ['book.xlsx', 'January'], ['readme.md', 'Reading list'], ['notes.txt', 'Second line'], ['page.html', '<h1>']]) {
          show(name);
          await shows(name, text);
        }
        fs.writeFileSync(path.join(docs, 'pictures.md'), '![](picture.png)');
        for (const name of ['pictures.md', 'picture.png']) {
          show(name);
          await look.until(`state.path?.endsWith('${name}') && docEl.querySelector('img')?.naturalWidth > 0`, `the picture in ${name}`);
        }
        // As large as the screen, also for the next file, until it's made small again.
        const { screen } = require('electron');
        const filled = () => { const { width, height } = window().getBounds(), { workArea: all } = screen.getDisplayMatching(window().getBounds()); return Math.abs(width - all.width) < 4 && Math.abs(height - all.height) < 4; };  // Windows rounds, with its text enlarged
        const fills = async (yes, how) => { for (let i = 0; i < 200 && filled() !== yes; i++) await wait(30); assert.equal(filled(), yes, how); };
        await look.click('#look-large');
        await fills(true, 'the button');
        await look.until("$('look-large').title.startsWith('Make it small')");
        show('report.docx');
        await shows('report.docx', 'Quarterly report');
        await fills(true, 'the next file too');
        await look.key('F11');
        await fills(false, 'F11');
        // The message Windows sends for a double-click on the bar.
        const twice = () => new Promise((resolve, reject) => require('child_process').execFile('powershell.exe', ['-NoProfile', '-Command',
          `(Add-Type -PassThru -Name Post -Namespace Test -MemberDefinition '[DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);')::PostMessage([IntPtr]${window().getNativeWindowHandle().readBigUInt64LE()}, 0xa3, [IntPtr]2, [IntPtr]0)`],
        { windowsHide: true }, (e) => (e ? reject(e) : resolve())));
        await twice();
        await fills(true, 'a double-click on the bar');
        await twice();
        await fills(false, 'and another');

        // One key after another: the last one is what shows.
        for (const name of ['paper.pdf', 'book.xlsx', 'report.docx', 'notes.txt']) show(name);
        await shows('notes.txt', 'Second line');

        // Its page can't get at anything else, nor write.
        const refused = (code) => look.js(`(${code}).then(() => 'allowed', () => 'refused')`);
        assert.equal(await refused(`window.api.readFile(${JSON.stringify(path.join(docs, 'report.docx'))})`), 'refused');
        assert.equal(await refused(`window.api.readFile(${JSON.stringify(path.join(docs, 'picture.png'))})`), 'allowed', 'but a picture beside it, for Markdown');
        assert.equal(await look.js(`window.api.writeFile(${JSON.stringify(path.join(docs, 'notes.txt'))}, 'x')`), null);
        assert.equal(await look.js(`window.api.listDocs(${JSON.stringify(docs)}, true)`), null);
        assert.equal(fs.readFileSync(path.join(docs, 'notes.txt'), 'utf8'), 'First line\r\nSecond line\r\n');

        await look.key(' ');
        for (let i = 0; i < 100 && (window().isVisible() || heard.at(-1) !== 'closed'); i++) await wait(20);
        assert(!window().isVisible() && heard.at(-1) === 'closed', 'Space closes it');
        assert.equal(await look.js('state.path'), null, 'and the file is let go');

        show('people.csv');
        await shows('people.csv', 'Taipei');
        await look.key('Enter');
        await showing('people.csv');
        assert(!window().isVisible(), 'Enter opens it in Paperview');
        assert.equal(forgive().join(' | '), '');  // nothing went wrong in its page
        fs.writeFileSync(path.join(docs, 'broken.docx'), 'not a zip');
        show('broken.docx');
        await look.until("$('look-name').textContent === 'broken.docx' && docEl.querySelector('.pv-cannot h2')?.textContent === 'This document can\\'t be opened'", 'why a file cannot be shown');
        forgive();

        // Switched off and on again, it makes its window anew.
        await main.pressed('window.api.lookSwitch(false)');
        await main.pressed('window.api.lookSwitch(true)');
        await connect();
        show('notes.txt');
        for (let i = 0; i < 200 && !window()?.isVisible(); i++) await wait(20);
        assert(window()?.isVisible(), 'quick look, switched on again');
      } finally {
        for (const name of ['broken.docx', 'pictures.md']) fs.rmSync(path.join(docs, name), { force: true });
        await main.pressed('window.api.lookSwitch(false)');
        program?.destroy();
        assert(!window(), 'switched off, the window goes');
        assert(!fs.existsSync(path.join(userData, 'quick-look')));
      }
    },

    'a workbook changes sheets': async () => {
      await open('book.xlsx');
      await main.click("[...document.querySelectorAll('.sheet-tabs button')].find((b) => b.textContent === 'Income')");
      await says('5400');
      assert(!(await main.js("document.getElementById('doc').innerText.includes('1200')")));
      // It's opened again where it was left, and the keys step through them.
      await open('people.csv');
      assert.equal(await main.js("document.getElementById('sheet-tabs').children.length"), 0, 'one sheet needs no tabs');
      await open('book.xlsx');
      await says('5400');
      await main.key('Ctrl+PageUp');
      await says('1200');
      await main.key('Ctrl+PageUp');
      await main.key('Ctrl+PageDown');
      await says('5400');
      await main.js("showFolder(state.root)");
      await main.until("document.getElementById('sheet-bar').hidden", 'the bar to go while browsing');
      await open('book.xlsx');
      await main.click('.sheet-tabs button');
      await says('1200');
    },

    'the bar with the sheets stays while they scroll, and each keeps its place': async () => {
      await open('styled.xlsx');
      await main.js('viewer.scrollTop = 700');
      const bar = "document.getElementById('sheet-bar').getBoundingClientRect()";
      assert(await main.js(`${bar}.bottom <= innerHeight + 1 && ${bar}.top >= viewer.getBoundingClientRect().bottom - 1`), 'under the sheet, not over it');
      await main.key('Ctrl+PageDown');
      await main.until('state.view.sheets.shown() === 1 && viewer.scrollTop === 0', 'the next one, from its top');
      await main.key('Ctrl+PageUp');
      await main.until('state.view.sheets.shown() === 0 && Math.abs(viewer.scrollTop - 700) < 3', 'the first one where it was');
      // At every step of a zoom the headings are there and at the top, then too.
      const heads = "(() => { const top = viewer.getBoundingClientRect().top, h = document.querySelector('.sheet-head').getBoundingClientRect(), p = document.querySelector('.sheet-rows.pinned').getBoundingClientRect(), th = document.querySelector('.sheet-head th:nth-child(2)'); return [Math.abs(h.top - top) < 1.5, Math.abs(p.top - h.bottom) < 2.5, getComputedStyle(th).visibility === 'visible' && th.textContent.startsWith('A')].join(); })()";
      await main.until("!docEl.classList.contains('zooming')", 'the zoom it opened with to end');
      assert.equal(await main.js(heads), 'true,true,true', 'as it opens');
      for (const by of [0.1, 0.1, 0.3, -0.2, -0.3]) assert.equal(await main.js(`zoomBy(${by}), ${heads}`), 'true,true,true', `zoomed by ${by}`);
      await wait(400);
      assert.equal(await main.js(heads), 'true,true,true', 'and once it is done');
      await main.js('fit(); viewer.scrollTop = 700');
      await wait(300);
      const whole = "document.getElementById('doc-size').offsetHeight >= Math.floor(pages()[0].offsetHeight) - 1";
      assert(await main.js(whole), 'all of it');
      for (const key of ['Ctrl+PageDown', 'Ctrl+PageUp', 'Ctrl+PageDown']) { await main.key(key); await wait(300); assert(await main.js(whole), 'none is cut off'); }
      await main.key('Ctrl+PageUp');  // it opens there again
      await main.until('state.view.sheets.shown() === 0');
    },

    'a sheet says what it hides, adds up European numbers, and is compared to its last row': async () => {
      const files = ['long before.xlsx', 'long after.xlsx', 'hidden.xlsx'].map((n) => path.join(docs, n)), euro = path.join(docs, 'euro.csv');
      for (const f of files) fs.copyFileSync(path.join(docs, '..', path.basename(f)), f);
      fs.writeFileSync(euro, 'Naam;Bedrag\nAda;1.234,56\nLin;10,50\nSam;2,5\n');
      const bar = () => main.js("$('sheet-says').textContent"), count = (text) => main.until(`$('compare-count').textContent === ${JSON.stringify(text)}`, text);
      const pick = (c) => main.js(`(() => { const g = gridNow(); Object.assign(picks, { from: { r: 1, c: ${c} }, to: { r: g.lastRow, c: ${c} } }); drawPicks(); })()`);
      try {
        await openAt(euro);
        await main.until('Boolean(gridNow())');
        await pick(1);
        assert.equal(await bar(), 'Sum 1.247,56   Average 415,85   Count 3');

        await openAt(files[2]);
        await main.until('Boolean(gridNow())');
        assert.equal(await main.js("docEl.querySelector('.sheet-note').textContent"), '1 row and 1 column are hidden in this file, and shown here in grey.');
        assert.deepEqual(await main.js("[...document.querySelectorAll('.sheet-rows tr')].filter((t) => t.classList.contains('hid')).map((t) => t.cells[1].textContent)"), ['Lin']);
        assert.deepEqual(await main.js("[...$('sheet-tabs').children].map((t) => t.title)"), ['Team', 'Old (hidden in this file)']);
        await pick(2);
        assert.equal(await bar(), 'Sum 50   Average 25   Count 2', 'as Excel adds it up');

        await openAt(files[0]);
        await main.js(`compareWith(${JSON.stringify(files[1])})`);
        await count('No changes in the first 5,000 rows. Row 5,500 and 1 more below differ.');
        assert.deepEqual(await main.js("[...$('sheet-tabs').children].map((t) => t.classList.contains('changed'))"), [true, false]);
        await main.js("pickSheet('Short')");
        await count('No changes in the text');
        fs.copyFileSync(files[0], files[1]);
        await main.js('closeCompare()');
        await main.js(`compareWith(${JSON.stringify(files[1])})`);
        await count('No changes in the text');
        await main.js('closeCompare()');
      } finally {
        await cleanUp(...files, euro);
      }
    },

    'the row under the mouse is tinted all over, also in a tall cell': async () => {
      const file = path.join(docs, 'tall.csv');
      fs.writeFileSync(file, `Name,${'A heading for a wide column '.repeat(2)},Notes\nAda,Yes,"${'A long note about her.\n'.repeat(30)}"\nLin,No,Short\n`);
      try {
        await openAt(file);
        await main.js('zoomTo(1)');
        const cell = "[...document.querySelectorAll('.sheet-rows:not(.pinned) tr')].find((t) => t.textContent.includes('Ada')).cells[2]";
        const box = await main.until(`(() => { const r = ${cell}?.getBoundingClientRect(); return r?.height > 230 && r.width > 230 && { x: r.left, y: r.top, w: r.width, h: Math.min(r.height, 600) }; })()`, 'a cell that large');
        await main.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x + 30, y: box.y + 60 });
        await main.until(`${cell}.matches(':hover')`);
        await wait(300);
        const { webContents } = require('electron').BrowserWindow.getAllWindows()[0];
        const colorAt = async (x, y) => (await webContents.capturePage({ x: Math.round(x), y: Math.round(y), width: 4, height: 4 })).toBitmap().subarray(0, 4).toString('hex');
        const edge = await colorAt(box.x + box.w - 12, box.y + 60), middle = await colorAt(box.x + box.w / 2, box.y + box.h / 2);
        assert.equal(middle, edge);
        assert.notEqual(middle, 'ffffffff');
      } finally {
        await cleanUp(file);
      }
    },

    'a column is resized by dragging its edge, and reset by double-clicking it': async () => {
      await open('book.xlsx');
      const tab = (name) => main.click(`[...document.querySelectorAll('.sheet-tabs button')].find((b) => b.textContent === '${name}')`);
      await tab('Costs');
      await says('1200');
      const edge = "document.querySelectorAll('.sheet-head .col-edge')[0]";
      const size = () => main.js("['.sheet-head th:nth-child(2)', '.sheet-rows td:nth-child(2)', '.sheet-rows td:nth-child(3)'].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().width))");
      const before = await size();
      const at = await main.js(`(() => { const r = ${edge}.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
      await main.drag(at, { x: at.x + 80, y: at.y });
      const [head, first, second] = await size();
      assert(Math.abs(head - before[0] - 80) < 3 && head === first, `${before} became ${[head, first, second]}`);
      assert.equal(second, before[2]);
      await tab('Income');
      await says('5400');
      assert.deepEqual(await size(), before);
      await tab('Costs');
      await says('1200');
      assert.equal((await size())[0], head, 'the width is kept while the file is open');
      await main.click(edge);
      await main.click(edge, 0, 2);
      await main.until(`Math.round(document.querySelector('.sheet-head th:nth-child(2)').getBoundingClientRect().width) === ${before[0]}`, 'the width to go back');
      assert.deepEqual(await size(), before);
    },

    'a sheet keeps its colours, wraps long text and keeps its headings in view': async () => {
      await open('styled.xlsx');
      await main.until("document.querySelector('.sheet-rows td')?.textContent === 'Task'");
      const colour = await main.js("getComputedStyle(document.querySelector('.sheet-rows td')).backgroundColor");
      if (colour !== 'rgb(170, 32, 32)') throw new Error('the heading is ' + colour);
      const [note, short] = await main.js("['First', 'Task 2'].map((t) => [...document.querySelectorAll('.sheet-rows td')].find((c) => c.textContent === t).parentElement.offsetHeight)");
      if (note < short * 2) throw new Error(`the long note's row is ${note}px high, the others ${short}px`);
      await main.js('viewer.scrollTop = 1500');
      await main.until("(() => { const cell = document.querySelector('.sheet-rows td'), at = cell.getBoundingClientRect(); return viewer.scrollTop > 1000 && document.elementFromPoint(at.left + 5, at.top + 5) === cell; })()", 'the headings to stay in view');
    },

    'a long sheet and a long Markdown file are only laid out where they show, and searched whole': async () => {
      const csv = path.join(docs, 'more', 'long.csv'), md = path.join(docs, 'more', 'long.md');
      fs.writeFileSync(csv, 'Name,Number,Note\n' + Array.from({ length: 4000 }, (_, i) => `person ${i},${i},note of ${i}`).join('\n'));
      fs.writeFileSync(md, Array.from({ length: 700 }, (_, i) => `## Part ${i}\n\nThe text of part ${i}, ${'which goes on '.repeat(i % 12)}and ends.\n`).join('\n'));
      const look = async (text, says) => {
        await main.js(`void (document.getElementById('find-input').value = ${JSON.stringify(text)}, runFind())`);
        await main.until(`${count} === '${says}'`, `${says} for ${text}`);
        assert.equal(await main.until(inView, `${text} in view`), text);
      };
      try {
        await main.js(`openPath(${JSON.stringify(csv)})`);
        assert(await main.js("docEl.querySelectorAll('.sheet-rows tr').length") < 1000, 'not every row is there');
        await main.key('Ctrl+f');
        await look('note of 3900', '1 of 1');
        await look('person 12', '1 of 111');
        assert(await main.js("docEl.querySelectorAll('.sheet-rows tr').length") < 1500, 'still not');
        assert.equal(await main.js("(async () => { const t = await state.view.texts(); await state.view.ensureText(); return state.view.parts().findIndex((el, i) => textUnder(el).text !== t[i]); })()"), -1, 'what is searched is what shows');
        assert.equal(await main.js("state.view.texts().then((t) => [...findIn(t.join(''), '3900note')].length)"), 0, 'a cell ends where the next begins');
        const copied = await main.js("(() => { const r = new Range(); r.selectNodeContents(document.querySelector('.pv-sheet')); getSelection().removeAllRanges(); getSelection().addRange(r); const s = getSelection().toString(); getSelection().removeAllRanges(); return s; })()");
        assert(copied.includes('note of 0') && copied.includes('note of 3999'));
        await main.js(`openPath(${JSON.stringify(csv)}, true)`);
        await main.js("(() => { const r = new Range(); r.selectNodeContents(document.querySelector('.pv-sheet')); getSelection().removeAllRanges(); getSelection().addRange(r); document.querySelector('.pv-sheet').dispatchEvent(new ClipboardEvent('copy', { bubbles: true })); getSelection().removeAllRanges(); })()");
        assert.equal(await main.js("docEl.querySelectorAll('.sheet-rows tr').length"), 4001, 'all of it is there to copy');
        await main.js(`openPath(${JSON.stringify(md)})`);
        await look('part 650,', '1 of 1');
        await look('part 3,', '1 of 1');
        await main.key('Escape');
      } finally {
        await cleanUp(csv, md);
      }
    },

    'a sheet works out formulas saved without results, and colours cells by their conditions': async () => {
      await open('checks.xlsx');
      await main.until("document.querySelector('.sheet-rows td')?.textContent === 'Done 1/2'", 'the result of the formula');
      // It rests on a result another sheet hasn't saved either, so it's shown as it is.
      await main.until("[...document.querySelectorAll('.sheet-rows td')].some((c) => c.textContent === '=Totals!A1+1')", 'the formula itself');
      const cell = (text) => `[...document.querySelectorAll('.sheet-rows td')].find((c) => c.textContent.startsWith('${text}'))`;
      const [done, waiting] = await main.js(`[${cell('DONE')}, ${cell('WAITING')}].map((c) => getComputedStyle(c).backgroundColor)`);
      if (done !== 'rgb(34, 170, 68)' || waiting === done) throw new Error(`done is ${done}, waiting ${waiting}`);
      const [note, column] = await main.js(`[${cell('A note')}, ${cell('Disk')}].map((c) => c.offsetWidth)`);
      if (note < column * 4) throw new Error(`the note is ${note}px wide, its column ${column}px`);
      assert(await main.js(`${cell('春季')}.classList.contains('runs-on')`), 'a Chinese title runs on over the empty cells beside it');
    },

    'the arrow keys scroll a wide page and turn pages, and go to other files only with Alt': async () => {
      await open('checks.xlsx');
      await main.until("document.querySelector('.sheet-rows td')?.textContent === 'Done 1/2' && viewer.scrollWidth > viewer.clientWidth + 100", 'a sheet wider than the window');
      for (let i = 0; i < 3; i++) await main.key('ArrowRight');
      await main.until('viewer.scrollLeft > 170', 'every press to scroll the sheet sideways');
      await main.js('viewer.scrollLeft = 1e6');
      await main.key('ArrowRight');
      await wait(300);
      assert.equal(await main.js("state.path.split(/[\\\\/]/).pop()"), 'checks.xlsx');
      const at = () => main.js("[baseName(state.path), pages().indexOf(visiblePage()) + 1]"), press = async (key) => { await main.key(key); await wait(150); };
      const six = await sixPages();
      await openAt(six);
      for (const n of [2, 3]) { await press('ArrowRight'); assert.deepEqual(await at(), ['six.pdf', n]); }
      await main.js('viewer.scrollTop += 100');
      await press('ArrowLeft');
      assert.deepEqual([...await at(), await main.js('Math.round(pages()[2].getBoundingClientRect().top - viewer.getBoundingClientRect().top)')], ['six.pdf', 3, 12], 'first to the start of this one');
      await press('ArrowLeft');
      assert.deepEqual(await at(), ['six.pdf', 2]);
      for (let i = 0; i < 8; i++) await press('ArrowRight');
      assert.deepEqual(await at(), ['six.pdf', 6], 'it stops at the last');
      // In the list too, where a click on a file leaves the keyboard.
      await main.click(row('notes.txt'));
      await showing('notes.txt');
      await press('ArrowRight');
      assert.equal((await at())[0], 'notes.txt', 'text has no pages to turn');
      const next = await main.js("baseName(neighbours(herePath()).next)");
      await main.key('Alt+ArrowDown');
      await showing(next);
      await main.key('Alt+ArrowUp');
      await showing('notes.txt');
      await main.key('Alt+ArrowLeft');
      await showing('six.pdf');
      await main.key('Alt+ArrowRight');
      await showing('notes.txt');
      await open('picture.png');
      await main.key('ArrowRight');
      await main.until("!state.path.endsWith('picture.png')", 'the file after a picture');
      await cleanUp(six);
    },

    'an HTML file runs as a page, and its code can be read': async () => {
      await open('page.html');
      const page = await pageAt(/page\.html/);
      await page.until("document.querySelector('h1').textContent === 'Drawn by its script'");
      await main.js('zoomWeb(1.5)');
      for (let i = 0; i < 100 && page.contents.getZoomFactor() < 1.4; i++) await wait(20);
      assert(page.contents.getZoomFactor() > 1.4, 'the page zooms');
      await more('#btn-web');
      await main.until("!webShown() && $('web-view').hidden", 'the code');
      for (let i = 0; i < 100 && !page.contents.isDestroyed(); i++) await wait(20);
      await more('#btn-web');
      await main.until('webShown()', 'the page again');
      const size = (await pageAt(/page\.html/)).contents.getZoomFactor();
      assert(Math.abs(size - 1) < 0.01, `it is as large as the 100% in the corner says, not ${size}`);
      await main.js('present()');
      assert.deepEqual(await main.js('[state.presenting, webShown()]'), [false, true], 'its code is not presented');
    },

    'a page gets the internet only once Windows has asked': async () => {
      let reached = 0;
      const server = require('net').createServer((socket) => { reached++; socket.on('error', () => {}).destroy(); });
      await new Promise((r) => server.listen(0, '127.0.0.1', r));
      const site = `127.0.0.1:${server.address().port}`, file = path.join(docs, 'online.html');
      const script = path.join(docs, 'online.js'), html = `<h1>Online</h1>\r\n<script src="online.js"></script><img src="https://${site}/seen">`;
      fs.writeFileSync(file, html);
      fs.writeFileSync(script, 'let a;');
      try {
        await main.js(`openPath(${JSON.stringify(file)})`);
        await main.until("!document.getElementById('web-bar').hidden && !document.getElementById('web-allow').hidden", 'the bar');
        assert.equal(await main.js('window.api.webAllow(web.path)'), false);
        assert.deepEqual(asked.splice(0), ['Let "online.html" use the internet?']);
        assert(await main.js("!document.getElementById('web-bar').hidden"), 'still offered');
        assert.equal(reached, 0);
        agreeOnce();
        await main.click('#web-allow');
        await main.until("document.getElementById('web-bar').hidden", 'the bar to go');
        for (let n = 0; !reached && n < 50; n++) await wait(100);
        assert(reached, 'it is let through');

        // Only what was agreed to: not another text in its place, nor in a script's.
        const offered = "!document.getElementById('web-bar').hidden && !document.getElementById('web-allow').hidden";
        const again = async (change) => { await wait(500); reached = 0; await change(); };
        const online = async () => { for (let n = 0; !reached && n < 50; n++) await wait(100); assert(reached && !(await main.js(offered)), 'still online'); };
        const offline = async () => { await main.until(offered, 'the bar to be back'); await wait(500); reached = 0; await main.js('window.api.webReload()'); await wait(500); assert.equal(reached, 0); };
        const text = (t) => main.js(`window.api.webText(web.path, ${JSON.stringify(t)})`);
        await again(() => text(html.replace('\r', '')));
        await online();
        await again(() => text(html + 'a secret'));
        await offline();
        await again(() => text(null));
        await offline();
        agreeOnce();
        await main.click('#web-allow');
        await online();
        await again(() => { fs.writeFileSync(script, 'let secret;'); return main.js('window.api.webReload()'); });
        await offline();
        forgive();
      } finally {
        await open('notes.txt');
        for (const f of [file, script]) fs.rmSync(f, { force: true });
        server.close();
      }
    },

    'text added to a Word file is saved in a copy': async () => {
      const before = fs.readFileSync(path.join(docs, 'report.docx'));
      await open('report.docx');
      const saved = await addTextAndSave('report signed.docx');
      assert(saved.length > before.length, 'the copy holds more than the original');
      assert(fs.readFileSync(path.join(docs, 'report.docx')).equals(before), 'the original is as it was');
      await main.until("[...document.querySelectorAll('#doc img')].some((i) => i.naturalWidth > 0)", 'the saved text in the copy');
    },

    'text added to a PDF is saved in a copy': async () => {
      const before = fs.readFileSync(path.join(docs, 'paper.pdf'));
      await open('paper.pdf');
      await addTextAndSave('paper signed.pdf');
      assert(await main.js("Promise.all(pages().map((p) => p.pdfView.page.getTextContent())).then((all) => all.some((t) => t.items.some((i) => i.str.includes('Signed by Ada'))))"), 'the text is on the page, as text');
      assert(fs.readFileSync(path.join(docs, 'paper.pdf')).equals(before), 'the original is as it was');
      await says('Page one of the paper');
    },

    'the text of a PDF is changed and added to, in a copy that has it as text': async () => {
      const { PDFDocument, StandardFonts } = require('./pdf-lib.min.js');
      const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica);
      for (const words of [['Meeting on Monday', 'Bring the red folder'], ['Second page, also on Monday']]) {
        const page = doc.addPage([500, 400]);
        words.forEach((w, i) => page.drawText(w, { x: 40, y: 340 - i * 60, size: 16, font }));
      }
      const file = path.join(docs, 'plan.pdf');
      fs.writeFileSync(file, await doc.save());
      const before = fs.readFileSync(file);
      const items = () => main.js('state.stamps.map((s) => s.text ?? s.kind)');
      const typing = () => main.until('document.activeElement.isContentEditable', 'the text to take typing');
      const said = () => main.js(`Promise.all(pages().map(async (p) => (await p.pdfView.page.getTextContent()).items.map((i) => i.str).join(' ')))`);
      try {
        await main.js(`openPath(${JSON.stringify(file)})`);
        await showing('plan.pdf');
        await main.click('#btn-edit');

        // Text that's only looked at stays the PDF's own.
        await clickAt(await lineOn('Bring the red'));
        await typing();
        assert.equal(await main.js('state.selected.text'), 'Bring the red folder');
        await main.key('Escape');
        assert.deepEqual(await items(), []);

        await clickAt(await lineOn('Bring the red'));
        await typing();
        await main.key('Ctrl+a');
        await main.type('Bring the blue folder');
        await main.key('Escape');
        await clickAt(await emptySpot());
        await typing();
        await main.type('مرحبا بالعالم');
        await main.key('Escape');
        assert.deepEqual(await items(), ['Bring the blue folder', 'مرحبا بالعالم']);
        await main.key('Ctrl+z');
        assert.deepEqual(await items(), ['Bring the blue folder']);
        await main.key('Ctrl+y');
        assert.deepEqual(await items(), ['Bring the blue folder', 'مرحبا بالعالم']);
        await main.key('Ctrl+z');
        await main.key('Ctrl+z');
        await main.key('Ctrl+Shift+z');
        assert.deepEqual(await items(), ['Bring the blue folder']);
        await clickAt(await emptySpot());
        await typing();
        await main.type('مرحبا بالعالم');
        await main.key('Escape');

        // Everywhere, as one change.
        await main.key('Ctrl+h');
        await main.js("document.getElementById('replace-find').value = 'monday', document.getElementById('replace-by').value = 'friday'");
        await main.click('#replace-row button');
        await main.until('state.stamps.length === 4', 'both lines to be replaced');
        assert.deepEqual((await items()).slice(2), ['Meeting on Friday', 'Second page, also on Friday']);
        await main.key('Escape');

        saveAs('plan edited.pdf');
        await main.click('#btn-save');
        await showing('plan edited.pdf');
        assert(await main.js("!document.body.classList.contains('pdf-editing')"), 'back to reading');
        const [first, second] = await said();
        for (const w of ['Meeting on Friday', 'Bring the blue folder', 'مرحبا بالعالم']) assert(first.includes(w), `${w} in ${first}`);
        for (const w of ['Monday', 'red']) assert(!(first + second).includes(w), `no ${w} in ${first} ${second}`);
        assert(second.includes('Second page, also on Friday'));
        assert(fs.readFileSync(file).equals(before), 'the original is as it was');
      } finally {
        await open('paper.pdf');
        for (const name of ['plan.pdf', 'plan edited.pdf']) fs.rmSync(path.join(docs, name), { force: true });
      }
    },

    'shapes, links, fields and white parts are put on a PDF, and saved in a copy': async () => {
      const { PDFDocument } = require('./pdf-lib.min.js');
      const tool = async (name) => {
        const menu = await main.js(`document.querySelector('[data-tool="${name}"]').closest('.menu')?.id || ''`);
        if (menu) await main.click(`[data-menu="${menu}"]`);
        await main.click(`[data-tool="${name}"]`);
        if (menu) assert(await main.js(`$('${menu}').hidden && pdfEdit.tool === '${name}' && document.querySelector('[data-menu="${menu}"]').getAttribute('aria-pressed') === 'true'`), `${name} is picked, on its button`);
      };
      const kinds = () => main.js('state.stamps.map((s) => s.kind)');
      const draw = async (x1, y1, x2, y2) => main.drag(await emptySpot(x1, y1), await emptySpot(x2, y2));
      try {
        await open('paper.pdf');
        await main.click('#btn-edit');
        for (const [name, y] of [['rect', 0.3], ['arrow', 0.35], ['pen', 0.4]]) { await tool(name); await draw(0.2, y, 0.4, y + 0.03); }
        // A box that's only filled, with text on top.
        await tool('rect');
        await draw(0.2, 0.45, 0.45, 0.52);
        await main.click('#shape-outlined');
        assert.deepEqual(await main.js("[state.selected.outline, state.selected.fill, state.selected.el.querySelector('rect').getAttribute('stroke')]"), [false, '#ffffff', 'none']);
        await clickAt(await emptySpot(0.25, 0.48));
        await main.until('document.activeElement.isContentEditable', 'text on the box to take typing');
        await main.type('On top');
        await main.key('Escape');
        await tool('field');
        await draw(0.5, 0.3, 0.8, 0.33);
        await main.key('Ctrl+a');
        await main.type('Your name');
        await tool('link');
        await draw(0.5, 0.4, 0.8, 0.43);
        assert.deepEqual(await kinds(), ['box', 'line', 'pen', 'box', 'text', 'field', 'link']);

        // A link that goes nowhere yet isn't saved.
        await main.click('#btn-save');
        await main.until("document.getElementById('toast').textContent.startsWith('Say where this link goes')", 'to be asked where the link goes');
        await main.type('example.com');
        await main.key('Enter');

        await tool('cover');
        const at = await lineOn('Page one of the paper');
        await main.drag({ x: at.x - at.w / 2 - 6, y: at.y - at.h }, { x: at.x + at.w / 2 + 6, y: at.y + at.h });
        assert.deepEqual((await kinds()).at(-1), 'box');
        const target = saveAs('paper edited.pdf');
        await main.click('#btn-save');
        await showing('paper edited.pdf');
        assert(!(await main.js('pages()[0].pdfView.page.getTextContent().then((t) => t.items.map((i) => i.str).join(" "))')).includes('Page one'));
        assert((await main.js('pages()[0].pdfView.page.getTextContent().then((t) => t.items.map((i) => i.str).join(" "))')).includes('On top'));
        assert.deepEqual(await main.js('pages()[0].pdfView.page.getAnnotations().then((l) => l.map((a) => a.url || a.fieldName).sort())'), ['Your name', 'https://example.com/']);
        assert.equal((await PDFDocument.load(fs.readFileSync(target))).getForm().getTextField('Your name').getText(), undefined);
        assert((await wordsIn(path.join(docs, 'paper.pdf'))).includes('Page one of the paper'));
        assert(!(await wordsIn(target)).includes('Page one'), 'what was covered is nowhere in the file');
      } finally {
        await open('paper.pdf');
        fs.rmSync(path.join(docs, 'paper edited.pdf'), { force: true });
      }
    },

    'white out takes out all that is under it, and a page with half a picture under it becomes one': async () => {
      const { PDFDocument, StandardFonts, rgb } = require('./pdf-lib.min.js');
      const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica), form = doc.getForm();
      const scan = await main.js("(() => { const c = Object.assign(document.createElement('canvas'), { width: 200, height: 100 }), g = c.getContext('2d'); g.fillStyle = '#c00'; g.fillRect(0, 0, 200, 100); return c.toDataURL('image/png'); })()");
      for (let i = 0; i < 2; i++) {
        const page = doc.addPage([400, 500]);
        page.drawText('Kept line ' + i, { x: 40, y: 450, size: 16, font });
        const field = form.createTextField('secret' + i);
        field.addToPage(page, { x: 40, y: 380, width: 200, height: 24 });
        field.setText('4929 1234');
        if (i) page.drawImage(await doc.embedPng(scan), { x: 40, y: 100, width: 300, height: 200 });
      }
      const file = path.join(docs, 'secrets.pdf');
      fs.writeFileSync(file, await doc.save());
      const drawOn = async (n, x1, y1, x2, y2) => {
        await main.click('[data-tool="cover"]');
        const at = (x, y) => main.js(`(() => { const p = pages()[${n}]; p.scrollIntoView(); const r = p.getBoundingClientRect(); return { x: r.left + r.width * ${x}, y: r.top + r.height * ${y} }; })()`);
        await main.drag(await at(x1, y1), await at(x2, y2));
      };
      try {
        await main.js(`openPath(${JSON.stringify(file)})`);
        await showing('secrets.pdf');
        await main.click('#btn-edit');
        await main.until('pdfEdit.on');
        await drawOn(0, 0.08, 0.17, 0.65, 0.26);  // the first page's field
        await drawOn(1, 0.3, 0.5, 0.5, 0.6);  // a part of the second's picture
        const target = saveAs('secrets edited.pdf');
        await main.click('#btn-save');
        await showing('secrets edited.pdf');
        await main.until("document.getElementById('toast').textContent.includes('all one picture')", 'word of what became of the page');
        const saved = await PDFDocument.load(fs.readFileSync(target));
        assert.deepEqual(saved.getForm().getFields().map((f) => f.getName()), ['secret1'], 'the covered field is gone, and the other one stays');
        assert.deepEqual(await main.js('Promise.all(pages().map((p) => p.pdfView.page.getTextContent().then((t) => t.items.map((i) => i.str).join(""))))'), ['Kept line 0', '']);
        // The picture as it's in the file now: red, and white where it was covered.
        const seen = await main.js(`(async () => { const p = pages()[1].pdfView.page, v = p.getViewport({ scale: 1 }), c = Object.assign(document.createElement('canvas'), { width: v.width, height: v.height }); await p.render({ canvas: c, viewport: v }).promise; const g = c.getContext('2d'), at = (x, y) => { const [r, gr] = g.getImageData(x * v.width, y * v.height, 1, 1).data; return r > 150 && gr < 60 ? 'red' : r > 240 && gr > 240 ? 'white' : r + ',' + gr; }; return [at(0.2, 0.7), at(0.4, 0.55), at(0.05, 0.95)]; })()`);
        assert.deepEqual(seen, ['red', 'white', 'white']);
        const pictures = saved.context.enumerateIndirectObjects().filter(([, o]) => /\/Subtype \/Image/.test(String(o.dict || ''))).length;
        assert.equal(pictures, 1, 'and the picture with what was covered is not in it');
      } finally {
        await open('paper.pdf');
        for (const name of ['secrets.pdf', 'secrets edited.pdf']) fs.rmSync(path.join(docs, name), { force: true });
      }
    },

    'a web page inside a Word file is left out, and no document asks to open a link by itself': async () => {
      const zip = await require('./jszip.min.js').loadAsync(fs.readFileSync(path.join(docs, 'report.docx')));
      const name = 'word/document.xml', xml = await zip.file(name).async('string'), rels = 'word/_rels/document.xml.rels';
      zip.file(name, xml.replace(/<w:sectPr/, '<w:altChunk xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rIdPage"/><w:sectPr'));
      zip.file('word/page.html', '<meta http-equiv="refresh" content="0;url=https://example.com/opened"><p>From the page</p>');
      zip.file(rels, (await zip.file(rels)?.async('string') || '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>').replace('</Relationships>', '<Relationship Id="rIdPage" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/aFChunk" Target="page.html"/></Relationships>'));
      const file = path.join(docs, 'chunk.docx'), { dialog } = require('electron'), ask = dialog.showMessageBox;
      let questions = 0;
      dialog.showMessageBox = async () => { questions++; return { response: 1 }; };
      try {
        fs.writeFileSync(file, await zip.generateAsync({ type: 'nodebuffer' }));
        await openAt(file);
        await says('Quarterly report');
        await says("a web page inside it, which isn't shown");
        assert.equal(await main.js("docEl.querySelectorAll('iframe').length"), 0);
        await wait(1600);  // since the last click
        await main.js("window.open('https://example.com/by-itself'), void document.body.append(Object.assign(document.createElement('iframe'), { id: 'try', srcdoc: '<meta http-equiv=\"refresh\" content=\"0;url=https://example.com/frame\">' }))");
        await wait(500);
        assert.equal(questions, 0);
        forgive();  // what stopped the frame is in the log
      } finally {
        dialog.showMessageBox = ask;
        await main.js("document.getElementById('try')?.remove()");
        await open('paper.pdf');
        fs.rmSync(file, { force: true });
      }
    },

    'the fields of a PDF are filled in on the page, and saved in a copy': async () => {
      const { PDFDocument } = require('./pdf-lib.min.js');
      const doc = await PDFDocument.create(), form = doc.getForm(), sheets = [doc.addPage([400, 500]), doc.addPage([400, 500])];
      const name = form.createTextField('name');
      for (const page of sheets) name.addToPage(page, { x: 40, y: 440, width: 200, height: 24 });
      form.createTextField('city').addToPage(sheets[0], { x: 40, y: 400, width: 200, height: 24 });
      form.createCheckBox('agree').addToPage(sheets[0], { x: 40, y: 360, width: 20, height: 20 });
      const size = form.createRadioGroup('size');
      ['S', 'L'].forEach((o, i) => size.addOptionToPage(o, sheets[0], { x: 40 + i * 40, y: 320, width: 20, height: 20 }));
      const file = path.join(docs, 'form.pdf');
      fs.writeFileSync(file, await doc.save());
      const before = fs.readFileSync(file);
      const box = (name, i = 0) => `document.querySelectorAll('#doc .pv-form input')[${['name', 'city', 'agree', 'size'].indexOf(name) + i}]`;
      const holds = () => main.js("[...document.querySelectorAll('#doc .pv-form input')].map((i) => (/radio|checkbox/.test(i.type) ? i.checked : i.value))");
      const unsaved = () => main.js("!document.getElementById('btn-save').hidden");
      try {
        await main.js(`openPath(${JSON.stringify(file)})`);
        await showing('form.pdf');
        await main.until("document.querySelectorAll('#doc .pv-form input').length === 6", 'the fields of both pages');
        assert(!(await unsaved()));

        await main.click(box('name'));
        await main.type('Jane Example');
        assert(await unsaved(), 'before the field is left');
        await main.click(box('city'));
        await main.type('مدينة');
        await main.click(box('agree'));
        await main.click(box('size', 1));
        assert.deepEqual(await holds(), ['Jane Example', 'مدينة', true, false, true, 'Jane Example'], 'the same field on the other page too');

        // Kept meanwhile, as a crash would find it.
        await main.until("keeper.what.includes('Jane Example')", 'a copy of it');
        await main.until('window.api.itemsRead(state.path).then(Boolean)', 'the copy to be written');
        assert.deepEqual(await main.js("(async () => { const { fields } = JSON.parse(await window.api.itemsRead(state.path)); return fields.length; })()"), await main.js('state.view.form.filled().length'));

        // One at a time, to nothing left to save.
        await main.key('Ctrl+z');
        assert.deepEqual(await holds(), ['Jane Example', 'مدينة', true, false, false, 'Jane Example']);
        for (let i = 0; i < 3; i++) await main.key('Ctrl+z');
        assert.deepEqual(await holds(), ['', '', false, false, false, '']);
        assert(!(await unsaved()));
        for (let i = 0; i < 3; i++) await main.key('Ctrl+y');
        assert.deepEqual(await holds(), ['Jane Example', 'مدينة', true, false, false, 'Jane Example']);
        for (let i = 0; i < 3; i++) await main.key('Ctrl+z');
        assert(!(await unsaved()));

        await main.click(box('name'));
        await main.type('Ada');
        await main.click(box('city'));
        await main.type('مدينة');
        await main.click(box('agree'));
        // Another file asks about them first.
        await main.js('answer = false, questions = []');
        await main.js(`openPath(${JSON.stringify(path.join(docs, 'paper.pdf'))})`);
        assert.deepEqual(await main.js('questions'), ['form.pdf']);
        await showing('form.pdf');
        await main.js('answer = true, questions = []');

        saveAs('form filled.pdf');
        await main.click('#btn-save');
        await showing('form filled.pdf');
        assert(!(await unsaved()));
        await main.until("document.querySelectorAll('#doc .pv-form input').length === 6");
        assert.deepEqual(await holds(), ['Ada', 'مدينة', true, false, false, 'Ada']);
        assert(fs.readFileSync(file).equals(before), 'the original is as it was');

        // Other programs find the values, and something to show in each field.
        const saved = await PDFDocument.load(fs.readFileSync(path.join(docs, 'form filled.pdf')));
        assert.equal(saved.getForm().getTextField('city').getText(), 'مدينة');
        assert(saved.getForm().getCheckBox('agree').isChecked());
        for (const f of saved.getForm().getFields()) for (const w of f.acroField.getWidgets()) assert(w.getAppearances()?.normal, `${f.getName()} has something to show`);

        // Signed and filled in at once, in the filled copy.
        await main.click(box('name'));
        await main.type(' Lovelace');
        const both = await addTextAndSave('form signed.pdf');
        assert((await PDFDocument.load(both)).getForm().getTextField('name').getText().includes('Lovelace'));
      } finally {
        await open('paper.pdf');
        for (const name of ['form.pdf', 'form filled.pdf', 'form signed.pdf']) fs.rmSync(path.join(docs, name), { force: true });
      }
    },

    'pages of a PDF are deleted, put back, and saved in a copy': async () => {
      const six = await sixPages();
      const before = fs.readFileSync(six);
      const bar = () => main.js("document.getElementById('pages-says').textContent");
      try {
        await openPages(six);
        assert.equal(await bar(), '6 pages');
        assert(await main.js("document.getElementById('pages-delete').disabled && document.getElementById('btn-save').hidden"));

        // Picked with the mouse, with Ctrl and with Shift, and deleted.
        await main.click(thumb(2));
        await main.click(thumb(4), 2);
        assert.deepEqual(await picked(), [2, 4]);
        await main.click('#pages-delete');
        assert.deepEqual(await left(), [1, 3, 5, 6]);
        assert.equal(await bar(), '4 pages, 2 deleted');
        await main.click(thumb(5));
        await main.click(thumb(6), 8);
        await main.key('Delete');
        assert.deepEqual(await left(), [1, 3]);
        assert.deepEqual(await main.js("[...document.querySelectorAll('.page-thumb span')].map((el) => el.textContent)"), ['1', '2'], 'numbered as they will be');

        // Put back one Delete at a time.
        await main.key('Ctrl+z');
        assert.deepEqual(await left(), [1, 3, 5, 6]);
        assert.deepEqual(await picked(), [5, 6]);

        // Never all of them.
        await main.key('Ctrl+a');
        await main.key('Delete');
        assert.deepEqual(await left(), [1, 3, 5, 6]);

        // With the keyboard: 3 and 5, from 1.
        await main.key('Escape');
        await main.click(thumb(1));
        await main.key('ArrowRight');
        await main.key('Shift+ArrowRight');
        assert.deepEqual(await picked(), [3, 5]);
        await main.key('Escape');

        // Leaving asks first, and no leaves it all as it is.
        await main.js('answer = false');
        await main.key('Escape');
        assert.deepEqual(await main.js('questions.splice(0)'), ['six.pdf']);
        assert.deepEqual(await left(), [1, 3, 5, 6]);
        await main.js('answer = true');

        const target = saveAs('six edited.pdf');
        await main.click('#btn-save');
        await showing('six edited.pdf');
        assert.deepEqual(await wordsOnPages(), ['Sheet 1', 'Sheet 3', 'Sheet 5', 'Sheet 6']);
        assert(await main.js("document.getElementById('pages-view').hidden && document.getElementById('btn-save').hidden && !viewer.inert"));
        assert(fs.readFileSync(target).length < before.length, 'the copy is smaller');
        assert(fs.readFileSync(six).equals(before), 'the original is as it was');

        // A page that's turned is saved turned, and nothing is asked with nothing deleted.
        await main.js('goToPage(3)');
        await main.js('rotate(90)');
        assert.deepEqual(await main.js('[state.rotation, pages().indexOf(visiblePage())]'), [90, 2], 'turned, at the same page');
        await toPages();
        await main.click(thumb(1));
        await main.click('#pages-delete');
        saveAs('six turned.pdf');
        await main.key('Ctrl+s');
        await showing('six turned.pdf');
        assert.deepEqual(await main.js('pages().map((p) => p.pdfView.page.rotate)'), [90, 90, 90]);
        await toPages();
        await main.click('#pages-close');
        assert(await main.js("document.getElementById('pages-view').hidden"));
      } finally {
        await main.js('answer = true');
        await open('paper.pdf');
        for (const name of ['six.pdf', 'six edited.pdf', 'six turned.pdf']) fs.rmSync(path.join(docs, name), { force: true });
      }
    },

    'pages of a PDF are moved and turned, and saved in a copy': async () => {
      const six = await sixPages();
      const before = fs.readFileSync(six);
      // From the middle of one page to just left of the middle of another, in steps, as a hand does.
      const drag = async (from, to, side = -20) => {
        await main.until("!document.getAnimations().some((a) => a.id === 'glide')", 'the pages to stand still');
        const at = await main.js(`[${thumb(from)}, ${thumb(to)}].map((el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })`);
        const mouse = (type, x, y) => main.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
        await mouse('mousePressed', at[0].x, at[0].y);
        for (const k of [0.1, 0.5, 1]) await mouse('mouseMoved', at[0].x + (at[1].x + side - at[0].x) * k, at[0].y + (at[1].y - at[0].y) * k);
        return () => mouse('mouseReleased', at[1].x + side, at[1].y);
      };
      const marked = () => main.js("document.querySelectorAll('.drop-before, .drop-after').length");
      try {
        await openPages(six);

        // The last page to the front, with a line where it will go, and it stays picked.
        let drop = await drag(6, 1);
        assert.equal(await marked(), 1);
        await drop();
        assert.deepEqual(await left(), [6, 1, 2, 3, 4, 5]);
        assert.deepEqual(await picked(), [6]);
        assert.equal(await marked(), 0);

        // Esc lets go of a drag, with nothing moved.
        drop = await drag(1, 5);
        await main.key('Escape');
        await drop();
        assert.deepEqual(await left(), [6, 1, 2, 3, 4, 5]);

        // Two together, to past the last.
        await main.click(thumb(1));
        await main.click(thumb(3), 2);
        await (await drag(3, 5, 20))();
        assert.deepEqual(await left(), [6, 2, 4, 5, 1, 3]);
        assert.deepEqual(await picked(), [1, 3]);

        // By key, one place at a time, and no further than the end.
        await main.key('Alt+ArrowRight');
        assert.deepEqual(await left(), [6, 2, 4, 5, 1, 3]);
        await main.key('Alt+ArrowLeft');
        assert.deepEqual(await left(), [6, 2, 4, 1, 3, 5]);

        // Turned: these two only. Then each change is undone, the last first.
        await main.click('#pages-right');
        await main.key('Ctrl+Shift+r');
        await main.key('Ctrl+Shift+r');
        assert.deepEqual(await main.js('pageTools.turns'), [270, 0, 270, 0, 0, 0]);
        await main.key('Ctrl+z');
        await main.key('Ctrl+z');
        assert.deepEqual(await main.js('pageTools.turns'), [90, 0, 90, 0, 0, 0]);
        await main.key('Ctrl+z');
        await main.key('Ctrl+z');
        assert.deepEqual(await left(), [6, 2, 4, 5, 1, 3]);
        await main.key('Ctrl+z');
        await main.key('Ctrl+z');
        assert.deepEqual(await left(), [1, 2, 3, 4, 5, 6]);
        assert(await main.js("document.getElementById('btn-save').hidden && document.getElementById('pages-undo').disabled"), 'as it was, with nothing to save');

        // All three in one copy.
        await main.key('Escape');
        await (await drag(6, 1))();
        await main.key('Ctrl+r');
        await main.click(thumb(3));
        await main.key('Delete');
        const target = saveAs('six edited.pdf');
        await main.click('#btn-save');
        await showing('six edited.pdf');
        assert.deepEqual(await wordsOnPages(), ['Sheet 6', 'Sheet 1', 'Sheet 2', 'Sheet 4', 'Sheet 5']);
        assert.deepEqual(await main.js('pages().map((p) => [p.pdfView.page.view[2], p.pdfView.page.rotate])'), [[406, 90], [401, 0], [402, 0], [404, 0], [405, 0]]);
        assert(fs.existsSync(target) && fs.readFileSync(six).equals(before), 'the original is as it was');
      } finally {
        await open('paper.pdf');
        for (const name of ['six.pdf', 'six edited.pdf']) fs.rmSync(path.join(docs, name), { force: true });
      }
    },

    'a PDF that is locked can be written on, but its pages are not there to edit': async () => {
      // Two empty pages, with an owner's password and nothing allowed that changes them.
      const locked = path.join(docs, 'locked.pdf');
      fs.writeFileSync(locked, Buffer.from('JVBERi0xLjYKJb/3ov4KMSAwIG9iago8PCAvUGFnZXMgMiAwIFIgL1R5cGUgL0NhdGFsb2cgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL0NvdW50IDIgL0tpZHMgWyAzIDAgUiA0IDAgUiBdIC9UeXBlIC9QYWdlcyA+PgplbmRvYmoKMyAwIG9iago8PCAvQ29udGVudHMgNSAwIFIgL01lZGlhQm94IFsgMCAwIDIwMCAyMDAgXSAvUGFyZW50IDIgMCBSIC9SZXNvdXJjZXMgPDwgPj4gL1R5cGUgL1BhZ2UgPj4KZW5kb2JqCjQgMCBvYmoKPDwgL0NvbnRlbnRzIDYgMCBSIC9NZWRpYUJveCBbIDAgMCAyMDAgMjAwIF0gL1BhcmVudCAyIDAgUiAvUmVzb3VyY2VzIDw8ID4+IC9UeXBlIC9QYWdlID4+CmVuZG9iago1IDAgb2JqCjw8IC9MZW5ndGggMzIgL0ZpbHRlciAvRmxhdGVEZWNvZGUgPj4Kc3RyZWFtCvgzDfits8HMh20WE4Qu8Cehe2TdbscEAtd4SsI02JG4CmVuZHN0cmVhbQplbmRvYmoKNiAwIG9iago8PCAvTGVuZ3RoIDMyIC9GaWx0ZXIgL0ZsYXRlRGVjb2RlID4+CnN0cmVhbQoQjnhIM1YjR1mpvdOWccBAneKesBgwjeR1P8zobGBK2gplbmRzdHJlYW0KZW5kb2JqCjcgMCBvYmoKPDwgL0NGIDw8IC9TdGRDRiA8PCAvQXV0aEV2ZW50IC9Eb2NPcGVuIC9DRk0gL0FFU1YyIC9MZW5ndGggMTYgPj4gPj4gL0ZpbHRlciAvU3RhbmRhcmQgL0xlbmd0aCAxMjggL08gPDU2NmZhODczZWUzM2M3OTdjZDNiOTA0ZmRhZGY4MTRhZmEzNGRmOWEzOGY2ZWQ0MWI5ODRlMmM2ZGEyYWE2ZjU+IC9PRSA8PiAvUCAtMTAzNiAvUiA0IC9TdG1GIC9TdGRDRiAvU3RyRiAvU3RkQ0YgL1UgPDUwODE3NGMwZDkxODc3NWRkN2JjNDgwMzYxNGQxZmY5MDAyMTQ0Njk5MGI5ZTQxMTQwNzFhNGQ5MTA0OTg0YzE+IC9VRSA8PiAvViA0ID4+CmVuZG9iagp4cmVmCjAgOAowMDAwMDAwMDAwIDY1NTM1IGYgCjAwMDAwMDAwMTUgMDAwMDAgbiAKMDAwMDAwMDA2NCAwMDAwMCBuIAowMDAwMDAwMTI5IDAwMDAwIG4gCjAwMDAwMDAyMzUgMDAwMDAgbiAKMDAwMDAwMDM0MSAwMDAwMCBuIAowMDAwMDAwNDQ0IDAwMDAwIG4gCjAwMDAwMDA1NDcgMDAwMDAgbiAKdHJhaWxlciA8PCAvUm9vdCAxIDAgUiAvU2l6ZSA4IC9JRCBbPDZkZWNkNmUyMzVjOGMxNjE5Y2EwOWU3MTc5ZGQyZjg0Pjw2ZGVjZDZlMjM1YzhjMTYxOWNhMDllNzE3OWRkMmY4ND5dIC9FbmNyeXB0IDcgMCBSID4+CnN0YXJ0eHJlZgo4NjMKJSVFT0YK', 'base64'));
      try {
        await openAt(locked);
        await main.js('openPages()');
        await main.until("document.getElementById('toast').textContent === \"This PDF is locked against changes, so its pages can't be changed.\"");
        assert.equal(await main.js('showing()'), 'file');
        // It can still be signed and written on, for Export PDF.
        await main.click('#btn-edit');
        await mark('#btn-text');
        await main.until('document.activeElement.isContentEditable', 'text to be added');
        await main.type('Seen');
        await main.key('Escape');
        assert.deepEqual(await main.js('[pdfEdit.on, state.stamps[0].text]'), [false, 'Seen']);
        await main.js('removeStamp(state.stamps[0])');
        await main.key('Ctrl+e');
        assert(await main.js("$('mark-bar').hidden"), 'Ctrl+E puts it away');
      } finally {
        await open('paper.pdf');
        fs.rmSync(locked, { force: true });
      }
    },

    'Add PDF asks for a PDF in the Open panel': async () => {
      const six = await sixPages(), picker = await pageAt(/picker\/index\.html/);
      const { dialog } = require('electron'), browse = dialog.showOpenDialog;
      const total = () => main.js('pageTools.order.length');
      const choice = (name) => `[...document.querySelectorAll('#list li')].find((li) => li.querySelector('.label')?.textContent === ${JSON.stringify(name)})`;
      const ask = async () => {
        await picker.js("$('path').value = ''; $('list').replaceChildren()");  // of the last time
        await main.click('#pages-add');
        await picker.until(choice('paper.pdf'), "the open file's folder");
        await panelShows(true);
      };
      const added = async () => { await main.until('pageTools.order.length > 6', 'the added pages'); await panelShows(false); };
      try {
        await openPages(six);

        // Only PDFs, and folders on the way to them. The pages go after the picked one.
        await main.click(thumb(2));
        await ask();
        assert(!await picker.js(choice('notes.txt')));
        await picker.click(choice('paper.pdf'));
        await added();
        assert.deepEqual((await left()).slice(0, 3), [1, 2, 7]);
        assert.equal(await main.js('baseName(state.path)'), 'six.pdf');
        await main.key('Ctrl+z');

        // Nothing else is taken, typed in full either, and Escape leaves the pages as they were.
        await ask();
        assert.equal(await picker.js(`window.api.pick(${JSON.stringify(path.join(docs, 'notes.txt'))})`), 'Pick a PDF.');
        await picker.key('Escape');
        await panelShows(false);
        assert.equal(await total(), 6);
        assert.equal(await main.js('showing()'), 'pages');

        // Windows' own dialog, from the panel.
        let filters;
        dialog.showOpenDialog = async (_w, o) => { filters = o.filters; return { canceled: false, filePaths: [path.join(docs, 'paper.pdf')] }; };
        await ask();
        await picker.click('#browse-files');
        await added();
        assert.deepEqual(filters.map((f) => f.extensions), [['pdf']]);
        await main.key('Ctrl+z');
      } finally {
        dialog.showOpenDialog = browse;
        await open('paper.pdf');
        fs.rmSync(six, { force: true });
      }
    },

    'pages of another PDF are added, and picked ones saved as a PDF of their own': async () => {
      const six = await sixPages();
      const before = fs.readFileSync(six), paper = fs.readFileSync(path.join(docs, 'paper.pdf'));
      const count = Number(await main.js(`readPages(new Uint8Array(${JSON.stringify([...paper])})).then((p) => { p.close(); return p.sizes.length; })`));
      const added = Array.from({ length: count }, (_v, i) => 7 + i);
      const bar = () => main.js("document.getElementById('pages-says').textContent");
      try {
        await openPages(six);

        // Dropped just on the third page, so before or after it, and the new ones are picked. Undo takes them out again.
        await main.drop(path.join(docs, 'paper.pdf'), '.page-thumb[data-index="2"]');
        await main.until(`document.querySelectorAll('.page-thumb').length === ${6 + count}`, 'the added pages');
        await drawn();
        const order = await left();
        assert([2, 3].includes(order.indexOf(7)), 'they are where they were dropped');
        assert.deepEqual(order.filter((n) => n > 6), added);
        assert.deepEqual(await picked(), added);
        assert.equal(await main.js('baseName(state.path)'), 'six.pdf');
        await main.key('Ctrl+z');
        assert.deepEqual(await left(), [1, 2, 3, 4, 5, 6]);
        assert(await main.js("document.getElementById('btn-save').hidden"));

        // Redo puts them back in, picked, until something else is changed.
        for (const key of ['Ctrl+y', 'Ctrl+Shift+z']) {
          await main.key(key);
          assert.deepEqual(await left(), order, key);
          assert.deepEqual(await picked(), added);
          await main.key('Ctrl+z');
          assert.deepEqual(await left(), [1, 2, 3, 4, 5, 6]);
        }
        await main.click('#pages-redo');
        assert.deepEqual(await left(), order);
        assert(await main.js("document.getElementById('pages-redo').disabled"), 'nothing more to redo');
        await main.click('#pages-undo');
        await main.click(thumb(1));
        await main.key('Ctrl+r');
        assert(await main.js("document.getElementById('pages-redo').disabled"), 'a new change ends it');
        await main.key('Ctrl+z');

        // With pages changed, the file can't be moved, and it says what to do about it.
        await main.click(thumb(1));
        await main.key('Ctrl+r');
        assert(!await main.js('letGoOf([state.path])'));
        assert.equal(await main.js("document.getElementById('toast').textContent"), 'Save or undo the changes to the pages first.');
        await main.key('Ctrl+z');

        // Added with nothing picked, they're gone after Ctrl+Z, and the keyboard is where it was.
        await main.js("pickPage(1, 'only'); pickAllPages(false)");
        await main.js(`addPdfs([${JSON.stringify(path.join(docs, 'paper.pdf'))}])`);
        assert.deepEqual(await picked(), added.map((n) => n + count));
        await main.key('Ctrl+z');
        assert.deepEqual(await left(), [1, 2, 3, 4, 5, 6]);
        assert.deepEqual(await main.js("[...document.querySelectorAll('.page-thumb[tabindex=\"0\"]')].map((el) => Number(el.dataset.index) + 1)"), [2], 'Tab reaches a page');
        assert.equal(await main.js("document.activeElement.dataset.index"), '1');
        await main.key('ArrowRight');
        assert.deepEqual(await picked(), [3]);
        await main.key('Escape');
        await main.click(thumb(5), 8);
        assert.deepEqual(await picked(), [3, 4, 5], 'Shift+click goes on from the last pick');
        await main.key('Escape');

        // Something else than a PDF isn't added, nor opened.
        await main.drop(path.join(docs, 'notes.txt'), '#pages-grid');
        await main.until("document.getElementById('toast').textContent === 'Only PDFs can be added here.'");
        assert.deepEqual(await left(), [1, 2, 3, 4, 5, 6]);

        // As the Open panel hands it over: after the picked page. Then a page of each goes, and one is turned.
        await main.click(thumb(2));
        await main.js(`addPdfs([${JSON.stringify(path.join(docs, 'paper.pdf'))}])`);
        const next = 6 + 2 * count + 1;
        assert.deepEqual(await left(), [1, 2, ...added.map((n) => n + 2 * count), 3, 4, 5, 6]);
        await main.key('Escape');
        assert.equal(await bar(), `${6 + count} pages, ${count} added`);
        await main.click(thumb(1));
        await main.key('Delete');
        await main.click(thumb(next));
        await main.key('Ctrl+r');

        // The added page and the one before it, on their own. The view stays as it is.
        await main.click(thumb(2), 2);
        const some = saveAs('six some.pdf');
        await main.click('#pages-extract');
        await main.until("document.getElementById('toast').textContent.startsWith('Saved six some.pdf in ')");
        assert.equal(await main.js(`readPages(new Uint8Array(${JSON.stringify([...fs.readFileSync(some)])})).then((p) => { p.close(); return p.sizes.length; })`), 2);
        assert.equal(await main.js("showing()"), 'pages');

        saveAs('six edited.pdf');
        await main.click('#btn-save');
        await showing('six edited.pdf');
        const words = await wordsOnPages();
        assert.equal(words.length, 5 + count);
        assert.equal(words[0], 'Sheet 2');
        assert(words[1].includes('Page one of the paper'), words[1]);
        assert.deepEqual(words.slice(1 + count), ['Sheet 3', 'Sheet 4', 'Sheet 5', 'Sheet 6']);
        assert.equal(await main.js('pages()[1].pdfView.page.rotate'), 90);
        assert(fs.readFileSync(six).equals(before) && fs.readFileSync(path.join(docs, 'paper.pdf')).equals(paper), 'both originals are as they were');
      } finally {
        await open('paper.pdf');
        for (const name of ['six.pdf', 'six some.pdf', 'six edited.pdf']) fs.rmSync(path.join(docs, name), { force: true });
      }
    },

    'added text can be moved with the mouse and removed': async () => {
      await open('paper.pdf');
      await textOnPdf();
      await main.until('document.activeElement.isContentEditable');
      await main.type('Moved');
      await main.key('Escape');
      const at = () => main.js("(() => { const r = document.querySelector('.stamp .text').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()");
      const from = await at();
      await main.drag(from, { x: from.x + 60, y: from.y + 40 });
      const to = await at();
      assert(Math.abs(to.x - from.x - 60) < 3 && Math.abs(to.y - from.y - 40) < 3, `moved by ${to.x - from.x}, ${to.y - from.y}`);
      await main.click('.stamp .del');
      await main.until("!document.querySelector('.stamp') && document.getElementById('btn-save').hidden");

      // Left empty, it isn't there to copy or to save.
      const empty = async () => { await textOnPdf(); await main.until('document.activeElement.isContentEditable'); await main.js("void (document.activeElement.textContent = '')"); };
      await empty();
      await main.click('#btn-every');
      assert.equal(await main.js('state.stamps.length'), 0);
      await empty();
      await main.key('Ctrl+s');
      await main.until("document.getElementById('toast').textContent.startsWith('Nothing to save yet')");
      await main.js("$('text-size').value = 500, void $('text-size').dispatchEvent(new Event('input'))");
      await main.click('#pdf-date');
      assert.deepEqual(await main.js("[state.stamps[0].fontSize, $('text-size').value]"), [12, '12'], '500 is not a size, so the last one');
      await main.js('removeStamp(state.stamps[0])');

      // Printed, each page is a picture with all its detail, also those in view.
      const printed = await main.js("(async () => { let is; await withPagesForPrint(async () => { await new Promise((r) => setTimeout(r, 400)); is = pages().map((p) => p.pdfView.shown.tagName); }); return is; })()");
      assert(printed.length > 1 && printed.every((tag) => tag === 'IMG'), String(printed));
    },

    'a text file is edited and saved, keeping its line endings': async () => {
      await open('notes.txt');
      await main.click('#btn-edit');
      const editor = await pageAt(/editor\/index\.html/);
      await editor.click('.cm-line');
      await editor.key('Ctrl+a');
      await editor.type('Changed line');
      await editor.key('Enter');
      await editor.type('Second line');
      await main.click('#btn-edit-save');
      await main.until("document.getElementById('btn-edit-save').hidden", 'the changes to be saved');
      assert.equal(fs.readFileSync(path.join(docs, 'notes.txt'), 'utf8'), 'Changed line\r\nSecond line');
      await main.click('#btn-edit');
      await says('Changed line');
    },

    'the window stays after all, once the edits were saved for closing it': async () => {
      const file = path.join(docs, 'half.txt');
      fs.writeFileSync(file, 'Before');
      await openAt(file);
      await main.click('#btn-edit');
      const editor = await pageAt(/editor\/index\.html/);
      await editor.until("document.querySelector('.cm-content')?.innerText.includes('Before')", 'the file in the editor');
      await editor.click('.cm-line');
      await editor.key('Ctrl+a');
      await editor.type('After');
      await main.until('unsaved(state.path)', 'the edit');
      await open('paper.pdf');
      await textOnPdf();
      await main.until('document.activeElement.isContentEditable');
      await main.type('Not saved');
      await main.key('Escape');
      agreeOnce();  // to save the text file; the question about the PDF gets a no
      require('electron').BrowserWindow.fromWebContents(main.contents).close();
      await main.until('!edit.files.size', 'editing to end');
      assert.deepEqual(asked.splice(0), ['Save your changes to paper.pdf?']);
      await main.click('.stamp');
      await main.click('.stamp .del');
      await openAt(file);
      await says('After');
      await cleanUp(file);
    },

    'the editor keeps line endings that change on disk, and the keys of its find box': async () => {
      const file = path.join(docs, 'endings.txt'), read = () => fs.readFileSync(file, 'utf8');
      fs.writeFileSync(file, 'one\r\ntwo\r\nthree\r\n');
      await openAt(file);
      await main.click('#btn-edit');
      const editor = await pageAt(/editor\/index\.html/), text = "document.querySelector('.cm-content').innerText";
      const status = (words) => editor.until(`document.getElementById('format').textContent.includes(${JSON.stringify(words)})`, words);
      const save = async () => { await main.click('#btn-edit-save'); await main.until("document.getElementById('btn-edit-save').hidden", 'the changes to be saved'); };
      await status('CRLF');
      // Nothing unsaved: the new text shows, and its lines are saved with the endings they have.
      fs.appendFileSync(file, 'four\n');
      await editor.until(`${text}.includes('four')`, 'the line another program added');
      await status('Mixed');
      await editor.click('.cm-line');
      await editor.key('Ctrl+Home');
      await editor.type('X');
      await save();
      assert.equal(read(), 'Xone\r\ntwo\r\nthree\r\nfour\n');
      // Unsaved text kept over a file whose lines all end the same way by now.
      await editor.type('Y');
      fs.writeFileSync(file, 'one\r\ntwo\r\n');
      await editor.click('#keep-mine');
      await status('CRLF');
      await save();
      assert.equal(read(), 'XYone\r\ntwo\r\nthree\r\nfour\r\n');

      await editor.key('Ctrl+f');
      await editor.until("document.activeElement.matches('input')", 'the find box');
      await editor.type('two');
      await editor.key('Enter');
      await editor.key('Ctrl+Backspace');
      await editor.type('three');
      assert.match(await editor.js('document.activeElement.value'), /three$/, 'typing goes on in the find box');
      assert.equal(read(), 'XYone\r\ntwo\r\nthree\r\nfour\r\n');
      await editor.key('Escape');
      await main.click('#btn-edit');
      await main.until('!editActive()');
      fs.unlinkSync(file);
    },

    'code with Windows line endings has its numbers and marks on the right lines': async () => {
      const file = path.join(docs, 'windows.js');
      fs.writeFileSync(file, Array.from({ length: 100 }, (_, i) => `const n${i + 1} = ${i + 1};`).join('\r\n') + '\r\n');
      await main.js(`localStorage.setItem('wrapCode', 'yes'), openPath(${JSON.stringify(file)})`);
      await showing('windows.js');
      const block = "document.querySelector('#doc .text-block')";
      await main.until(`${block}.rowTops && ${block}.querySelector('span')`, 'numbers on coloured, wrapped code');
      assert.deepEqual((await main.js(`${block}.dataset.n`)).trimEnd().split('\n'), Array.from({ length: 100 }, (_, i) => String(i + 1)));
      await main.js("localStorage.setItem('wrapCode', 'no')");
      await open('notes.txt');
      fs.unlinkSync(file);
    },

    'a Markdown file opens whatever its links say': async () => {
      const file = path.join(docs, 'old links.md');
      fs.writeFileSync(file, '# Old links\n\n[menu](caf%E9.md) ![photo](na%EFve.png)\n\n- [ ] Buy milk\n\n- [x] Call Ada\n\n## Toast\n');
      await openAt(file);
      await says('menu');
      assert.deepEqual(await main.js("[...document.querySelectorAll('#doc li')].map((li) => [li.querySelector('input')?.checked, li.textContent.trim()])"), [[false, 'Buy milk'], [true, 'Call Ada']]);
      // A heading called as a part of the app is.
      assert.deepEqual(await main.js("(() => { toast('Said'); return [document.querySelector('#doc h2').textContent, document.querySelector('body > .toast').textContent, Boolean(docEl.querySelector('[name=toast]'))]; })()"), ['Toast', 'Said', true]);
      await open('notes.txt');
      fs.unlinkSync(file);
    },

    'the dark theme reaches diagrams and buttons, and only the pages are printed': async () => {
      const file = path.join(docs, 'diagram.md');
      const look = (scheme, media = '') => main.send('Emulation.setEmulatedMedia', { media, features: [{ name: 'prefers-color-scheme', value: scheme }] });
      const style = (sel, name) => main.js(`(() => { const el = document.querySelector('${sel}'), was = el.hidden; el.hidden = false; const v = getComputedStyle(el).${name}; el.hidden = was; return v; })()`);
      fs.writeFileSync(file, '```mermaid\ngraph TD; A-->B\n```\n');
      try {
        const drawn = async (scheme) => {
          await look(scheme);
          await open('notes.txt');
          await openAt(file);
          return main.js("document.querySelector('#doc .diagram').innerHTML.match(/#[0-9a-f]{6}|rgb\\([^)]+\\)/gi).join()");
        };
        assert.notEqual(await drawn('light'), await drawn('dark'), 'a diagram in the colours of the theme');
        assert.equal(await style('#name-ok', 'backgroundColor'), 'rgb(60, 107, 224)');
        await look('dark', 'print');
        for (const sel of ['#file-bar', '#hl-pop']) assert.equal(await style(sel, 'display'), 'none', sel);
      } finally {
        await main.send('Emulation.setEmulatedMedia', { media: '', features: [] });
        await cleanUp(file);
      }
    },

    'a copy is of the file it was asked for, as it was then': async () => {
      await open('report.docx');
      const target = saveAs('exported.pdf', () => main.js(`openPath(${JSON.stringify(path.join(docs, 'paper.pdf'))})`));
      await main.js('exportPdf()');
      await main.until("document.getElementById('toast').textContent.includes('Another file was opened')", 'word that nothing was saved');
      assert(!fs.existsSync(target));

      await textOnPdf();
      await main.until('document.activeElement.isContentEditable');
      await main.type('Stays');
      await main.key('Escape');
      await main.click('.stamp');
      await main.js('void (window.written = writeCopy(() => new Promise((r) => (window.write = r))))');
      await main.key('Delete');
      assert.equal(await main.js('state.stamps.length'), 1, 'nothing goes while a copy is written');
      await main.js('write(), written');
      await main.js('void select(state.stamps[0])');
      await main.key('Delete');
      assert.equal(await main.js('state.stamps.length'), 0);
    },

    'find counts the matches': async () => {
      await open('paper.pdf');
      await main.key('Ctrl+f');
      await main.until("document.activeElement.id === 'find-input'");
      await main.type('of the paper');
      await main.until("/2/.test(document.getElementById('find-count').textContent)", 'two matches');
      const bars = await main.js(`['', '1 of 2', 'No matches', '1234 of 5000+'].map((says) => { $('find-count').textContent = says; const b = $('find-bar').getBoundingClientRect(); return [b.x, b.width, $('find-prev').getBoundingClientRect().x, b.height].join(); })`);
      assert.equal(new Set(bars).size, 1, 'the find bar and its buttons stay where they are, whatever it finds');
      await main.key('Escape');
      await main.until("document.getElementById('find-bar').hidden");
      // Asked twice at once, the second waits for the text too.
      await main.js('openPath(state.path, true)');
      assert.equal(await main.js("(state.view.ensureText(), state.view.ensureText()).then(() => findRanges('of the paper').length)"), 2);
    },

    'a large photo takes only the pixels the screen shows, until it is zoomed or saved': async () => {
      const { nativeImage } = require('electron'), [w, h] = [4800, 3200];
      const photo = path.join(docs, 'more', 'photo.png');
      fs.writeFileSync(photo, nativeImage.createFromBitmap(Buffer.alloc(w * h * 4, 255), { width: w, height: h }).toPNG());
      const shownPixels = "(() => { const el = document.querySelector('.pv-image').firstElementChild; return el.tagName === 'IMG' ? el.naturalWidth : el.width; })()";
      const needed = "document.querySelector('.pv-image').getBoundingClientRect().width * devicePixelRatio";
      try {
        await main.js(`openPath(${JSON.stringify(photo)})`);
        await wait(400);
        const [has, need] = await main.js(`[${shownPixels}, ${needed}]`);
        assert(has >= need - 2 && has < need * 1.5, `${has} pixels across, where the screen shows ${need}`);
        assert.deepEqual(await main.js("(async () => { const c = await drawPicture(pages()[0], state.view, state.path, []); return [c.width, c.height]; })()"), [w, h], 'saved whole');
        assert.equal(await main.js(`(async () => { let n; await withPagesForPrint(async () => { await new Promise((r) => setTimeout(r, 500)); n = ${shownPixels}; }); return n; })()`), w, 'printed whole');
        await main.js('zoomTo(4)');
        await main.until(`${shownPixels} >= Math.min(${w}, ${needed} - 2)`, 'more pixels once zoomed in');
        await main.js('fit()');
        await main.until(`${shownPixels} < ${needed} * 1.5`, 'fewer again');
        assert.equal(await main.js("document.querySelector('.pv-image').childElementCount"), 1);
      } finally {
        await cleanUp(photo);
      }
    },

    'a long PDF is searched at once, and keeps few pages drawn': async () => {
      const long = path.join(docs, 'more', 'eighty.pdf');
      fs.writeFileSync(long, Buffer.from(await main.js(`(async () => {
        const { PDFDocument, StandardFonts } = await import(NODE_MODULES + 'pdf-lib/dist/pdf-lib.esm.min.js');
        const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica);
        for (let n = 1; n <= 80; n++) {
          const page = doc.addPage();
          for (let i = 0; i < 40; i++) page.drawText('Page ' + n + ', line ' + i + ' of it', { x: 50, y: 780 - i * 18, size: 11, font });
          if (n % 30 === 0) page.drawText('a Needle here', { x: 50, y: 40, size: 11, font });
        }
        return doc.saveAsBase64();
      })()`), 'base64'));
      try {
        await main.js(`openPath(${JSON.stringify(long)})`);
        await main.key('Ctrl+f');
        await main.type('needle');
        await main.until(`${count} === '1 of 2'`, 'two matches');
        assert.equal(await main.until(inView, 'the first match'), 'needle');
        assert.equal(await main.js("pages().findIndex((p) => p.contains(finder.ranges[0].startContainer))"), 29);
        assert(await main.js("document.querySelectorAll('.textLayer').length") < 20, 'only some pages have their text in place');
        await main.key('Enter');
        await main.until(`${count} === '2 of 2'`);
        assert.equal(await main.until(inView, 'the second'), 'needle');
        await main.key('Enter');
        await main.until(`${count} === '1 of 2'`, 'the first again');
        await main.key('Escape');
        // Scrolled through, only the pages in and around the view and the last ten stay drawn.
        for (let i = 0; i <= 16; i++) { await main.js(`void (viewer.scrollTop = viewer.scrollHeight * ${i / 16})`); await wait(90); }
        await wait(400);
        const drawn = "[...document.querySelectorAll('.pv-pdf-page canvas')].filter((c) => c.width > 1 && c.style.width).length";
        const kept = await main.js(drawn);
        assert(kept > 2 && kept <= 16, `${kept} pages drawn`);
        await main.js('state.view.away()');
        assert(await main.js(drawn) < 7, 'and fewer when minimized');
        // What Find reads is what's on the page, letter for letter.
        assert(await main.js("(async () => { const t = await state.view.texts(); await state.view.ensureText(); return t.every((x, i) => x && x === pages()[i].querySelector('.textLayer').textContent); })()"), 'the same text');
      } finally {
        await cleanUp(long);
      }
    },

    'a picture is copied from its menu, and with Ctrl+C as it shows': async () => {
      // Kept off the real clipboard, which belongs to whoever is using this PC.
      const { clipboard, nativeImage } = require('electron');
      const copied = [], write = clipboard.write;
      assert.equal(typeof write, 'function');
      clipboard.write = async ([item]) => { copied.push(nativeImage.createFromBuffer(Buffer.from(await (await item.getType('image/png')).arrayBuffer()))); };
      const menuOn = (name) => main.js(`void ${row(name)}.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 60, clientY: 200 }))`);
      const offered = "!document.querySelector('#file-menu [data-do=\"copy-image\"]').parentElement.hidden";
      const next = async (n) => { for (let i = 0; i < 100 && copied.length < n; i++) await wait(30); assert.equal(copied.length, n, 'a picture on the clipboard'); return copied[n - 1].getSize(); };
      try {
        await open('notes.txt');
        await menuOn('notes.txt');
        assert.equal(await main.js(offered), false);
        await main.key('Escape');
        await menuOn('picture.png');
        assert.equal(await main.js(offered), true);
        await main.click('#file-menu [data-do="copy-image"]');
        const size = await next(1);
        assert(await main.js("state.path.endsWith('notes.txt')"), 'the open file stays open');
        await open('picture.png');
        const real = await main.js("(() => { const i = document.querySelector('.pv-image img'); return { width: i.naturalWidth, height: i.naturalHeight }; })()");
        assert.deepEqual(size, real);
        await main.key('Ctrl+c');
        assert.deepEqual(await next(2), real);
        assert(copied[1].toBitmap().equals(copied[0].toBitmap()), 'the same picture either way');

        // Turned, it can be saved with nothing on it.
        await main.key('Ctrl+r');
        const turned = saveAs('picture turned.png');
        await main.click('#btn-save');
        await showing('picture turned.png');
        assert.deepEqual(nativeImage.createFromPath(turned).getSize(), { width: real.height, height: real.width });
        assert(await main.js("document.getElementById('btn-save').hidden"));
      } finally {
        clipboard.write = write;
        await cleanUp(path.join(docs, 'picture turned.png'));
      }
    },

    'the menu works with the mouse and the keyboard': async () => {
      await open('report.docx');
      await main.click('#btn-more');
      await main.until(shown('more-menu'));
      const first = await main.js('document.activeElement.id');
      await main.key('ArrowDown');
      assert.notEqual(await main.js('document.activeElement.id'), first);
      await main.key('Escape');
      await main.until("document.getElementById('more-menu').hidden");
      await main.click('#btn-more');
      await main.click('#viewer');
      await main.until("document.getElementById('more-menu').hidden");
    },

    'every shortcut in the menu is in the list of shortcuts': async () => {
      await main.key('F1');
      await main.until("document.getElementById('keys-dialog').open");
      const missing = await main.js(`(() => {
        // One row can hold two: Ctrl X V.
        const listed = new Set([...document.querySelectorAll('#keys-dialog dt')].flatMap((dt) => {
          const keys = [...dt.querySelectorAll('kbd')].map((k) => k.textContent), held = keys.filter((k) => ['Ctrl', 'Alt', 'Shift'].includes(k));
          return keys.filter((k) => !held.includes(k)).map((k) => [...held, k].join('+'));
        }));
        return [...document.querySelectorAll('.menu [data-key]')].map((b) => b.dataset.key).filter((k) => k !== 'F1' && !listed.has(k));  // F1 opens the list
      })()`);
      // Only what works for the open file, until all of them are asked for.
      const listed = () => main.js("[...document.querySelectorAll('#keys-groups dl > div')].filter((d) => d.offsetParent).length");
      const some = await listed();
      assert(await main.js("$('keys-scroll').scrollTop === 0 && $('keys-scroll').scrollWidth <= $('keys-scroll').clientWidth && document.activeElement.ariaLabel === 'Close'"), 'from the top');
      await main.click('#keys-all');
      assert(await listed() > some + 10, 'the rest');
      await main.key('Escape');
      assert.deepEqual(missing, []);
    },

    'a folder shows its files small, and says when there are none': async () => {
      await goTo(docs);
      await main.js('showFolder(state.root)');
      const card = (name) => `[...document.querySelectorAll('.card')].find((c) => c.title.endsWith(${JSON.stringify('\\' + name)}))`;
      const inSmall = (name, text) => main.until(`${card(name)}?.querySelector('.small')?.textContent.includes(${JSON.stringify(text)})`, `${name}, small`);
      await inSmall('people.csv', await main.js(`window.api.readFile(${JSON.stringify(path.join(docs, 'people.csv'))}).then((b) => new TextDecoder().decode(b).split(',')[0])`));
      await main.js(`${card('report.docx')}.scrollIntoView()`);
      await main.until(`${card('report.docx')}.querySelector('.small section.docx')?.offsetHeight > 0`, 'the first page of the document');
      assert(await main.js(`${card('people.csv')}.querySelector('.small').offsetHeight > 40`), 'more than its headings');
      const none = path.join(docs, 'nothing in it');
      fs.mkdirSync(none);
      await main.js(`showFolder(${JSON.stringify(none)})`);
      await main.until("!$('cards-none').hidden && $('cards-none').textContent === 'This folder is empty'", 'word that it is empty');
      await cleanUp(none);
    },

    'marking up has a bar of its own, and a damaged file says so in its place': async () => {
      const top = () => main.js("docEl.querySelector('.pv-page').getBoundingClientRect().top");
      await open('paper.pdf');
      const pdfWas = await top();
      await main.click('#btn-edit');
      await main.until("pdfEdit.on && !$('text-bar').hidden", 'the tools of a PDF');
      assert(await main.js("$('btn-mark').hidden && $('btn-edit').offsetParent === null"), 'they are the only ones');
      assert.equal(await top(), pdfWas, 'the page stays where it was');
      await main.click('#pdf-done');
      assert(await main.js("!pdfEdit.on && $('text-bar').hidden && $('btn-edit').offsetParent !== null"), 'and go');
      await open('report.docx');
      const was = await top();
      await mark('#btn-text');
      await main.type('Ada');
      await main.click('#text-larger');
      await main.click('#text-inks button:last-child');
      assert.deepEqual(await main.js("[state.selected.fontSize, state.selected.color, $('text-inks').lastElementChild.getAttribute('aria-pressed')]"), [13, '#c62828', 'true']);
      assert.equal(await top(), was, 'the page stays where it was');
      await main.js('removeStamp(state.selected)');
      await main.key('Escape');
      assert(await main.js("$('mark-bar').hidden"), 'Esc puts it away');
      const broken = path.join(docs, 'broken.pdf');
      fs.writeFileSync(broken, 'nope');
      await openAt(broken);
      assert.equal(await main.js("docEl.querySelector('.pv-cannot h2').textContent"), "This PDF can't be opened");
      assert(await main.js("$('btn-mark').hidden && $('btn-print').hidden"));
      forgive();
      await cleanUp(broken);
    },

    'the page keeps its width whether or not it scrolls': async () => {
      const lane = () => main.js('viewer.offsetWidth - viewer.clientWidth');
      await open('people.csv');
      assert.equal(await lane(), 12, 'a short file');
      await open('paper.pdf');
      assert.equal(await lane(), 12, 'a long one');
    },

    'a PDF with a password asks for it, and keeps it in what is filled in': async () => {
      const file = path.join(docs, 'secret.pdf'), box = "docEl.querySelector('.password input')";
      fs.copyFileSync(path.join(docs, '..', 'secret.pdf'), file);
      const says = () => main.js("docEl.querySelector('.pv-cannot').innerText");
      try {
        await openAt(file);
        await main.until(`document.activeElement === ${box}`, 'the keyboard in the box');
        assert.equal((await says()).trim().split('\n')[0], 'This PDF needs a password');
        assert(await main.js("$('btn-edit').hidden && $('btn-print').hidden && $('btn-find').hidden"), 'nothing to do with it yet');
        const top = await main.js(`${box}.getBoundingClientRect().top`);
        await main.type('open sesame');
        await main.key('Enter');
        await main.until("docEl.querySelector('.pv-cannot')?.innerText.includes('That isn\\'t the password')", 'word that it is wrong');
        assert.equal(await main.js(`${box}.getBoundingClientRect().top`), top, 'and nothing moves');
        await main.until(`document.activeElement === ${box} && !${box}.value`, 'the box again');
        await main.type('Open Sesame');
        await main.key('Enter');
        await main.until("docEl.querySelector('.textLayer')?.textContent.includes('Behind the door')", 'its page');
        // Not asked again while Paperview is open, and not kept anywhere else.
        await open('notes.txt');
        await openAt(file);
        await main.until("docEl.querySelector('.textLayer')?.textContent.includes('Behind the door')");
        assert(!(await main.js('JSON.stringify(localStorage)')).includes('Sesame'));

        await main.until("docEl.querySelector('.pv-form input')", 'its field');
        await main.click('#doc .pv-form input');
        await main.type('Jane');
        const filled = saveAs('secret filled.pdf');
        await main.key('Ctrl+s');
        await showing('secret filled.pdf');
        await main.until("docEl.querySelector('.pv-form input')?.value === 'Jane'", 'the copy, without asking');
        assert(fs.readFileSync(filled).includes('/Encrypt'), 'which has the password too');
        fs.rmSync(filled);
        await openAt(file);
        saveAs('secret open.pdf');
        await main.js('exportPdf()');
        await main.until("$('toast').textContent.endsWith('It opens without the password.')", 'word that this one has none');
      } finally {
        await main.js('pdfPasswords.clear()');
        for (const name of ['secret filled.pdf', 'secret open.pdf']) fs.rmSync(path.join(docs, name), { force: true });
        await cleanUp(file);
      }
    },

    'text selected in a PDF ends where the mouse is, also between two lines': async () => {
      await openAt(path.join(docs, 'aloud', 'long.pdf'));
      const mouse = (type, x, y) => main.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
      const picked = () => main.js('getSelection().toString().length');
      try {
        const lines = await main.until(`(() => {
          const port = viewer.getBoundingClientRect();
          const spans = [...pages()[0].querySelectorAll('.textLayer span')].filter((s) => s.textContent.trim() && s.childElementCount === 0);
          const all = Map.groupBy(spans, (s) => Math.round(s.getBoundingClientRect().top / 6));
          return all.size > 4 && [...all.values()].map((l) => ({ text: l.map((s) => s.textContent).join(''), left: Math.min(...l.map((s) => s.getBoundingClientRect().left)), top: Math.min(...l.map((s) => s.getBoundingClientRect().top)), bottom: Math.max(...l.map((s) => s.getBoundingClientRect().bottom)), right: Math.max(...l.map((s) => s.getBoundingClientRect().right)) }))
            .filter((l) => l.top > port.top && l.bottom < port.bottom).sort((a, b) => a.top - b.top);
        })()`, 'its text');
        const [first] = lines;
        await mouse('mousePressed', first.left + 1, (first.top + first.bottom) / 2);
        for (let i = 0, letters = 0; i < lines.length - 1; i++) {
          letters += lines[i].text.length + 2;
          for (const x of [first.left - 40, first.left + 60, first.left + 260, lines[i].right + 60]) {
            await mouse('mouseMoved', x, lines[i].bottom - 3);
            await mouse('mouseMoved', x, (lines[i].bottom + lines[i + 1].top) / 2);
            const n = await picked(), most = letters + lines[i + 1].text.length + 2;
            assert(n <= most, `${n} letters by line ${i + 1}, where there are ${most}`);
          }
        }
        await mouse('mouseReleased', first.left + 60, (lines[0].bottom + lines[1].top) / 2);
        assert(await picked() > 0 && await main.js("!docEl.classList.contains('selecting')"), 'it stays selected');
      } finally {
        await main.js("getSelection().empty(); $('hl-pop').hidden = true");
        await open('paper.pdf');
      }
    },

    'where a copy is saved is picked in the Open panel': async () => {
      const at = (...names) => path.join(docs, 'saves', ...names);
      fs.rmSync(at(), { recursive: true, force: true });
      fs.mkdirSync(at('letters'), { recursive: true });
      fs.copyFileSync(path.join(docs, 'paper.pdf'), at('paper.pdf'));
      const picker = await pageAt(/picker\/index\.html/);
      const row = (n, text) => picker.until(`document.visibilityState === 'visible' && document.querySelectorAll('#list .label')[${n}]?.textContent === ${JSON.stringify(text)}`, `${text} in row ${n + 1}`);
      const ask = () => { saveInPanel(); return main.js(`window.asked = window.api.saveDialog(${JSON.stringify(at('paper (signed).pdf'))}, 'pdf').then((p) => (window.answered = p)); window.answered = undefined; void 0`); };
      const answer = () => main.until('answered !== undefined && { p: answered }', 'the answer');
      try {
        // Enter saves beside the file, under the name it proposes.
        await ask();
        await row(0, 'Save as paper (signed).pdf');
        assert.equal(await picker.js("getSelection().toString() || $('path').value.slice($('path').selectionStart, $('path').selectionEnd)"), 'paper (signed)');
        assert(await picker.js("$('path').scrollLeft + $('path').clientWidth >= $('path').scrollWidth - 2"), 'the end of a long path shows');
        await picker.key('Enter');
        assert.equal((await answer()).p, at('paper (signed).pdf'));

        // A name of one's own goes along to another folder.
        await ask();
        await row(0, 'Save as paper (signed).pdf');
        await picker.type('mine');
        await row(0, 'Save as mine.pdf');
        await picker.click("[...document.querySelectorAll('#list li')].find((li) => li.textContent === 'letters')");
        await picker.until(`$('path').value === ${JSON.stringify(at('letters', 'mine.pdf'))}`, 'the name, in that folder');
        await row(0, 'Save as mine.pdf');
        await picker.key('Enter');
        assert.equal((await answer()).p, at('letters', 'mine.pdf'));

        // A name that's taken: another first, and to replace it only if that's picked.
        fs.writeFileSync(at('paper (signed).pdf'), 'x');
        await ask();
        await row(0, 'Save as paper (signed) (2).pdf');
        await row(1, 'Replace paper (signed).pdf');
        assert.equal(await picker.js(`window.api.save(${JSON.stringify(at('paper (signed).pdf'))}, false)`), 'A file has that name by now.');
        assert.match(await picker.js(`window.api.save(${JSON.stringify(at('a:b.pdf'))}, false)`), /^A name can't have/);
        await picker.key('ArrowDown');
        await picker.key('Enter');
        assert.equal((await answer()).p, at('paper (signed).pdf'));

        // A folder that isn't there yet is made.
        await ask();
        await row(0, 'Save as paper (signed) (2).pdf');
        await picker.js(`setPath(${JSON.stringify(at('new') + '\\')})`);
        await picker.until("document.querySelector('#list .where')?.textContent === 'in a new folder, new'");
        await picker.key('Enter');
        assert.equal((await answer()).p, at('new', 'paper (signed).pdf'));
        assert(fs.statSync(at('new')).isDirectory());

        await ask();
        await row(0, 'Save as paper (signed) (2).pdf');
        await picker.key('Escape');
        assert.equal((await answer()).p, null);
      } finally {
        fs.rmSync(at(), { recursive: true, force: true });
      }
    },

    'selected text in a PDF has one colour, also where its pieces overlap': async () => {
      await open('paper.pdf');
      try {
        const { x, y } = await main.until(`(() => {
          const layer = pages()[0].querySelector('.textLayer');
          if (!layer?.querySelector('span')) return false;
          for (const left of [60, 100]) {
            const piece = Object.assign(document.createElement('span'), { className: 'piece', textContent: 'mmmmmmmm' });
            piece.style.cssText = \`left: \${left}px; top: 20px; font: 20px/1 monospace; transform: none\`;
            layer.append(piece);
          }
          const r = new Range(), [a, b] = layer.querySelectorAll('.piece');
          r.setStart(a, 0);
          r.setEnd(b, 1);
          getSelection().removeAllRanges();
          getSelection().addRange(r);
          const box = layer.getBoundingClientRect();
          return { x: box.left, y: box.top + 28 };
        })()`, 'its text');
        await wait(200);
        const { webContents } = require('electron').BrowserWindow.getAllWindows()[0];
        const colorAt = async (left) => (await webContents.capturePage({ x: Math.round(x + left), y: Math.round(y), width: 4, height: 4 })).toBitmap().subarray(0, 4);
        const [none, one, both] = [await colorAt(30), await colorAt(75), await colorAt(115)];
        const apart = (a, b) => Math.max(...[...a].map((v, i) => Math.abs(v - b[i])));
        assert(apart(one, none) > 20, 'it shows');
        assert(apart(both, one) < 3, `${both.join()} over ${one.join()}`);
      } finally {
        await main.js("getSelection().empty(); document.querySelectorAll('.piece').forEach((s) => s.remove()); $('hl-pop').hidden = true");
      }
    },

    'zoomed in, a PDF is sharp where it is looked at': async () => {
      await open('paper.pdf');
      const covers = `(() => {
        const port = viewer.getBoundingClientRect(), one = devicePixelRatio * state.zoom;
        const seen = pages().filter((p) => { const r = p.getBoundingClientRect(); return r.bottom > port.top + 1 && r.top < port.bottom - 1; });
        return seen.length > 0 && seen.every((p) => {
          const part = p.querySelector('canvas.part'), r = part?.getBoundingClientRect(), page = p.getBoundingClientRect();
          return r && Math.abs(part.width / r.width - devicePixelRatio) < 0.01 && p.pdfView.part.res === one
            && r.top <= Math.max(port.top, page.top) + 1 && r.bottom >= Math.min(port.bottom, page.bottom) - 1 && r.left <= Math.max(port.left, page.left) + 1 && r.right >= Math.min(port.right, page.right) - 1;
        });
      })()`;
      const dark = "(() => { const c = document.querySelector('canvas.part'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 100) n++; return n; })()";
      try {
        await main.js('zoomTo(3); viewer.scrollTop = 0');
        await main.until(covers, 'the part in view');
        assert(await main.js(dark) > 100, 'with its words');
        await main.js('viewer.scrollTop = 1500');
        await main.until(covers, 'the part in view after scrolling');
        // Text that was changed doesn't show under the new one there either.
        await main.js("viewer.scrollTop = 0; { const { viewport: v, el } = pages()[0].pdfView, h = v.height / 100; state.stamps.push({ el: document.createElement('i'), replaces: { page: el, rects: Array.from({ length: 100 }, (_v, i) => ({ x: 0, y: i * h, w: v.width, h })) } }); } state.view.hideText()");
        await main.until(covers, 'it to be drawn again');
        assert.equal(await main.js(dark), 0, 'without them');
        await main.js('state.stamps = []; state.view.hideText()');
        await main.until(covers);
        const printed = await main.js("(async () => { let n; await withPagesForPrint(async () => { n = document.querySelectorAll('canvas.part').length; }); return n; })()");
        assert.equal(printed, 0, 'on paper the whole page is as sharp');
        await main.until(covers, 'it to come back after printing');
        await main.js('zoomTo(1)');
        await main.until("!document.querySelector('canvas.part')", 'the whole page to be enough');
      } finally {
        await main.js('state.stamps = []; fit()');
      }
    },

    'zooming and fitting change the size': async () => {
      await open('report.docx');
      const zoom = () => main.js("parseInt(document.getElementById('btn-fit').textContent)");
      await main.key('Ctrl+1');
      assert.equal(await zoom(), 100);
      await main.key('Ctrl+=');
      assert.equal(await zoom(), 110);
      await main.key('Ctrl+-');
      assert.equal(await zoom(), 100);
      await main.key('Ctrl+0');
    },

    'the first start sets things up, once': async () => {
      await main.js("localStorage.removeItem('askedUpdates'); void firstStart()");
      await main.until(shown('setup'));
      assert.equal(await main.js("document.querySelector('.main').inert"), true, 'the rest waits');
      await main.click('#setup-folders [data-folder="desktop"]');
      assert.equal(await main.js("[...setup.folders].join()"), 'desktop');
      await main.click('#setup-folders [data-folder="desktop"]');
      await main.click('#setup-next');
      await main.click('#setup-back');
      assert(await main.js("!document.querySelector('[data-step=folders]').hidden"), 'back to the folders');
      await main.click('#setup-next');
      await main.until("!document.querySelector('[data-step=updates]').hidden && document.getElementById('setup-next').disabled", 'an answer about updates, with none picked');
      const byItself = () => main.js('window.api.updatesByItself()');
      await main.click('#setup-updates [data-updates="yes"]');
      await main.until("!document.getElementById('setup-next').disabled");
      assert.equal(await byItself(), true);
      await main.click('#setup-updates [data-updates="no"]');
      await main.until("document.querySelector('[data-updates=no]').getAttribute('aria-checked') === 'true'");
      assert.equal(await byItself(), false);
      const done = () => main.until("document.getElementById('setup').hidden && !document.querySelector('.main').inert", 'the window to be there');
      await main.click('#setup-next');
      await done();
      await main.js('firstStart()');
      assert(await main.js("document.getElementById('setup').hidden"), 'it does not come back');
    },

    'Settings says which version this is, and leads through an update': async () => {
      await more('#btn-settings');
      await main.click('#about-news');
      await main.until("$('news-dialog').open && !$('settings-dialog').open && document.querySelectorAll('#news-list li').length > 0", 'what is new');
      await main.key('Escape');
      await more('#btn-settings');
      await main.until("$('settings-dialog').open");
      assert.match(await main.js("document.getElementById('about-version').textContent"), /^Paperview \d+\.\d+\.\d+$/);
      await main.js("showUpdate({ state: 'downloading', version: '9.0.0', percent: 40 })");
      assert(await main.js("document.getElementById('about-do').disabled && document.getElementById('about-update').textContent.includes('40%')"));
      await main.js("showUpdate({ state: 'ready', version: '9.0.0' })");
      assert.equal(await main.js("document.getElementById('about-do').textContent"), 'Restart to update');
      await main.key('Escape');
      await main.click('#btn-release');
      await main.until("$('settings-dialog').open", 'the button in the bar to lead there');
      await main.key('Escape');
      await main.js("showUpdate({ state: 'current' }); document.getElementById('btn-release').hidden = true");
    },

    'the signature window starts on Add signature, and the Open panel lists places': async () => {
      await open('report.docx');
      await mark('#btn-sign');
      await main.until("document.getElementById('sign-dialog').open && document.activeElement.id === 'sign-place'");
      const load = (what) => main.js(`(async () => {
        const files = new DataTransfer(), c = Object.assign(document.createElement('canvas'), { width: 40, height: 20 });
        c.getContext('2d').fillRect(0, 0, 40, 20);
        files.items.add(new File([${what}], 'scan.png', { type: 'image/png' }));
        document.getElementById('sign-file').files = files.files;
        document.getElementById('sign-file').onchange();
      })()`);
      await load("'no picture'");
      await main.until("document.getElementById('toast').textContent === 'That picture can\\'t be read.'", 'a damaged picture to be told');
      await load('await new Promise((r) => c.toBlob(r))');
      await main.until('trimmedPad()?.w > 40', 'the picture on the pad');
      // A saved one stays in its frame, also a tall one.
      const kept = await main.js(`(async () => {
        const c = Object.assign(document.createElement('canvas'), { width: 400, height: 300 });
        c.getContext('2d').fillRect(0, 0, 400, 300);
        await window.api.addSignature(c.toDataURL('image/png'));
        await fillSaved();
        const img = document.querySelector('.saved-sig img');
        await img.decode();
        const [a, b] = [img, img.parentElement].map((e) => e.getBoundingClientRect());
        for (const { id } of await window.api.listSignatures()) await window.api.removeSignature(id);
        return { inside: a.top >= b.top + 6 && a.bottom <= b.bottom - 6, shape: a.width / a.height };
      })()`);
      assert(kept.inside && Math.abs(kept.shape - 4 / 3) < 0.05, JSON.stringify(kept));
      await main.key('Escape');
      await main.key('Ctrl+o');
      await main.until("$('quick-dialog').open && $('quick-list').lastElementChild.textContent.startsWith('Look everywhere')", 'the search');
      await main.type('~');
      const picker = await pageAt(/picker\/index\.html/);
      await picker.until("document.visibilityState === 'visible' && document.querySelectorAll('#list li').length > 0", 'the panel');
      await picker.key('Escape');
    },

    'back and forward go between two files, unsaved edits stay marked, and Ctrl+W closes': async () => {
      await open('readme.md');
      await open('people.csv');
      await main.key('Alt+ArrowLeft');
      await showing('readme.md');
      await main.key('Alt+ArrowRight');
      await showing('people.csv');
      await main.key('Alt+ArrowLeft');
      await showing('readme.md');
      await main.click('#btn-edit');
      const editor = await pageAt(/editor\/index\.html/);
      await editor.until("document.querySelector('.cm-content')?.innerText.includes('Reading list')", 'the file in the editor');
      await editor.click('.cm-line');
      await editor.type('Draft ');
      await main.until("document.querySelector('#cards-path .file.unsaved')?.textContent === 'readme.md'", 'the dot at the end of the path');
      await open('people.csv');
      const did = await main.js("(window.did = [], window.printDoc_ = printDoc, window.exportPdf_ = exportPdf, printDoc = () => did.push('print'), exportPdf = () => did.push('export'), did.length)");
      for (const key of ['Ctrl+p', 'Ctrl+Shift+s', 'Ctrl+e']) await main.key(key);
      assert.deepEqual([did, await main.js("(printDoc = printDoc_, exportPdf = exportPdf_, did.join())"), await main.js("$('toast').textContent.startsWith('Only PDFs and text can be edited')")], [0, 'print,export', true]);
      assert(await main.js(`${row('readme.md')}.classList.contains('unsaved')`), 'the file is marked in the list');
      await main.key('Ctrl+o');
      await main.until("document.querySelector('#quick-list li')?.textContent.includes('readme.md') && document.querySelector('#quick-list li').textContent.includes('Not saved')", 'it comes first in Quick open');
      await main.key('Enter');
      await showing('readme.md');
      await main.click('#btn-edit-save');
      await main.until("!document.querySelector('.unsaved')", 'the marks to go once saved');
      await main.key('Ctrl+w');
      await main.until('!state.path && browsing()', 'the file to close, and its folder to show');
    },

    'a file from elsewhere has the window to itself, and leads back': async () => {
      const away = path.join(docs, '..', 'elsewhere');
      fs.mkdirSync(away);
      for (const name of ['far.txt', 'near far.txt']) fs.writeFileSync(path.join(away, name), 'From far away');
      const lists = (name) => main.until(`${opened} === 'docs' && sidebarShown() && document.querySelector('#doc-list .current')?.title.endsWith('${name}')`, `the list to show ${name}`);
      await open('notes.txt');
      assert.equal(await main.js("document.body.dispatchEvent(Object.assign(new Event('dragover', { bubbles: true }), { dataTransfer: { types: ['text/plain'] } })); document.body.classList.contains('dragging')"), false, 'dragged text is no file to drop');
      await main.drop(path.join(away, 'far.txt'), '#viewer');
      await showing('far.txt');
      await main.until("alone.on && !sidebarShown() && $('btn-back').textContent.trim() === 'Back to notes.txt'", 'it to be alone');
      assert.equal(await main.js("[baseName(state.root), localStorage.getItem('sidebarHidden')].join()"), 'docs,', 'the list stays what it was');
      await main.key('Alt+ArrowDown');
      await showing('near far.txt');
      assert(await main.js("alone.on && $('btn-back').textContent.includes('notes.txt')"), 'also with the next one there');
      await main.js('saveSession()');
      assert.equal(await main.js("baseName(stored('session').path)"), 'notes.txt', 'which is what opens the next time');
      await main.click('#btn-back');
      await showing('notes.txt');
      await lists('notes.txt');
      assert(await main.js("!alone.on && $('btn-back').hidden"));
      // Of a folder in the list, one opened here is in the list.
      await main.js(`(async () => { await openFolder(${JSON.stringify(away)}, true); await setPins([${JSON.stringify(away)}]); await openFolder(${JSON.stringify(docs)}, true); })()`);
      await main.js(`openAny(${JSON.stringify(path.join(away, 'far.txt'))})`);
      await showing('far.txt');
      await main.until(`${opened} === 'elsewhere' && !alone.on`, 'its folder to open in the list');
      await main.key('Alt+ArrowLeft');
      await showing('notes.txt');
      await main.until(`${opened} === 'docs'`);
      await main.js('setPins([])');
      await main.js("$('keys-dialog').showModal(); $('keys-dialog').dispatchEvent(new MouseEvent('mouseup', { button: 3, bubbles: true, cancelable: true }))");
      await wait(300);
      assert(await main.js("state.path.endsWith('notes.txt')"), 'the mouse goes nowhere behind a dialog');
      await main.js("$('keys-dialog').close(); state.stamps.push({ el: document.createElement('i') }); answer = false");
      await main.js('goHistory(-1)');
      assert.deepEqual(await main.js("[questions.splice(0).length, baseName(state.path), baseName(state.root)]"), [1, 'notes.txt', 'docs'], 'kept, the file keeps its list too');
      await main.js('state.stamps = []; answer = true');
      // Paperview is started with the file it had open last time: that one leads back to nothing.
      const last = { root: docs, path: path.join(docs, 'notes.txt'), folder: null };
      await main.js(`openFirst(${JSON.stringify(last.path)}, ${JSON.stringify(last)})`);
      await lists('notes.txt');
      assert(await main.js("!alone.on && $('btn-back').hidden"), 'no way back to itself');
      await main.js(`openFirst(${JSON.stringify(path.join(away, 'far.txt'))}, ${JSON.stringify(last)})`);
      await main.until("alone.on && $('btn-back').textContent.trim() === 'Back to notes.txt'", 'another one to lead back');
      await main.js(`localStorage.setItem('session', ${JSON.stringify(JSON.stringify(last))})`);
      await main.click('#btn-back');
      await lists('notes.txt');
    },

    'the panel in the top bar says what is open, leads to its folder, and searches': async () => {
      const says_ = () => main.js("document.getElementById('cards-path').innerText.replace(/\\s+/g, ' ').trim()");
      const inside = "document.querySelector('#cards-path button')";
      await main.js(`openAndList(${JSON.stringify(path.join(docs, 'more', 'item 3.txt'))})`);
      await showing('item 3.txt');
      assert.equal(await says_(), 'more › item 3.txt');
      assert(await main.js("$('btn-search').title.startsWith(state.path)"), 'pointed at, the whole path');
      await main.click(inside);
      await main.until("browsing() && cards.dir.endsWith('more')", 'the folder of the file');
      assert.equal(await says_(), 'docs › more');
      await main.click(inside);
      await main.until("browsing() && cards.dir.endsWith('docs')", 'the one it is in');
      await main.key('Escape');
      await showing('item 3.txt');
      await open('notes.txt');
      assert.equal(await says_(), 'notes.txt', 'the list beside it says which folder');
      const at = () => main.js("['#btn-sidebar', '#btn-more'].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().left))"), was = await at();
      const off = () => main.js("(() => { const mid = (el) => { const r = el.getBoundingClientRect(); return r.left + r.width / 2; }; return Math.abs(mid($('bar-panel')) - mid(document.querySelector('.pane'))); })()");
      assert(await off() < 5, 'the search is over the middle of the file');
      await main.click('#btn-sidebar');
      assert.equal(await says_(), 'docs › notes.txt');
      assert.deepEqual(await at(), was, 'no button moves');
      assert(await off() < 5, 'also without the sidebar');
      await main.click('#btn-sidebar');
      await main.click('#btn-search', 0, 1, 'right');
      await main.until(`${shown('file-menu')} && fileMenuPath === state.path`, "the file's menu");
      await main.key('Escape');
      const name = 'A rather long name for a file about very little at all, final version 3.txt', long = path.join(docs, 'more', name);
      fs.writeFileSync(long, 'long');
      try {
        await openAt(long);
        assert(await main.js("(() => { const p = $('bar-panel').getBoundingClientRect(), n = document.querySelector('#cards-path .file').getBoundingClientRect(), end = document.querySelector('#cards-path .end'); return n.left > p.left && n.right < p.right && end.getBoundingClientRect().right <= n.right + 1 && end.textContent.endsWith('.txt'); })()"), 'it fits, with its ending');
      } finally {
        await open('notes.txt');
        fs.rmSync(long);
      }
    },

    'a folder shows as cards, which keep their size when the list closes': async () => {
      await main.key('Ctrl+g');
      await main.until(shown('folder-view'));
      await main.key('Ctrl+,');
      await main.until("$('settings-dialog').open", 'Settings');
      await main.key('Escape');
      await main.until("!$('settings-dialog').open && !cards.listing.reading");
      await main.js('focusCard()');
      for (const key of ['Home', 'ArrowRight']) await main.key(key);
      assert.equal(await main.js('redrawCards(); pickTo(2); cards.picked.size'), 2, 'drawn again, a run still starts at the card with the keyboard');
      await main.js('pickCards([])');
      const size = () => main.js("(() => { const r = document.querySelector('.card').getBoundingClientRect(); return [r.width, r.height].map(Math.round).join(' by '); })()");
      const before = await size();
      await main.key('Ctrl+b');
      await wait(400);
      assert.equal(await size(), before);
      await main.key('Ctrl+b');
      await wait(400);
      await main.click("[...document.querySelectorAll('.card.folder')].find((c) => c.title.endsWith('more'))");
      await main.until("cards.dir.endsWith('more') && cards.listing?.dir === cards.dir && !cards.listing.reading", 'all of its cards');
      await main.click("[...document.querySelectorAll('.card')].find((c) => c.title.endsWith('item 3.txt'))");
      await showing('item 3.txt');
      await says('Item 3');
    },


    'the list hides and shows in one step, with the page at its new size and no scrollbar flashing by': async () => {
      await main.js(`void (window.toggle = async () => {
        const seen = [], { port1, port2 } = new MessageChannel();
        let go = true;
        // Read once a frame is laid out.
        port1.onmessage = () => { const p = pages()[0].getBoundingClientRect(); seen.push([p.left, p.width, viewer.offsetHeight - viewer.clientHeight].map(Math.round).join()); };
        setSidebar(!sidebarShown());
        (function frame() { requestAnimationFrame(() => { port2.postMessage(0); if (go) frame(); }); })();
        await new Promise((r) => setTimeout(r, 400));
        go = false;
        return seen;
      })`);
      for (const name of ['report.docx', 'paper.pdf']) {
        await open(name);
        await wait(300);
        for (const way of ['closing', 'opening']) {
          const seen = [...new Set(await main.js('toggle()'))];
          assert.equal(seen.length, 1, `${name}, ${way}: ${seen.join(' then ')}`);
          assert(seen[0].endsWith(',0'), 'no scrollbar along the bottom');
        }
      }
    },

    'two files show side by side, and one box opens anything': async () => {
      const view = () => require('electron').BrowserWindow.getAllWindows()[0].contentView.children.find((v) => v.webContents?.getURL().endsWith('renderer/index.html') && v.webContents !== main.contents);
      await open('report.docx');
      await main.click(row('people.csv'), 0, 1, 'right');
      await main.click('#file-menu [data-do="beside"]');
      await main.until("beside.path?.endsWith('people.csv') && !$('beside').hidden", 'the second file');
      for (let n = 0; n < 200 && !view(); n++) await wait(30);
      const side = new main.constructor(view().webContents);
      await side.until("docEl.innerText.includes('Taipei')", 'what is in it');
      const [slot, bounds] = [await main.js("(() => { const r = $('beside').getBoundingClientRect(); return [r.left, r.width].map(Math.round); })()"), view().getBounds()];
      assert(Math.abs(slot[0] + 1 - bounds.x) < 2 && Math.abs(slot[1] - 1 - bounds.width) < 2, 'it lies in its half');
      assert.equal(await main.js("document.title.startsWith('report.docx')"), true, 'the first stays');
      const refused = (code) => side.js(`(${code}).then(() => 'allowed', () => 'refused')`);
      assert.equal(await refused(`window.api.readFile(${JSON.stringify(path.join(docs, 'notes.txt'))})`), 'refused', 'it reads nothing else');
      assert.equal(await side.js(`window.api.listDocs(${JSON.stringify(docs)}, true)`), null);
      await main.click('#btn-more');
      await main.until('!beside.visible', 'it to step aside for a menu');
      await main.key('Escape');
      await main.until('beside.visible');
      await side.click('#look-open');
      await showing('people.csv');
      await main.until("beside.path.endsWith('report.docx')", 'them to change places');
      await side.until("docEl.innerText.includes('Quarterly report')");
      await side.key('Ctrl+o');
      await main.until("$('quick-dialog').open", 'its shortcuts to work as the others do');
      await main.type('notes');
      await main.until("quick.items[0]?.path?.endsWith('notes.txt')");
      await main.key('Ctrl+Enter');
      await main.until("beside.path.endsWith('notes.txt')", 'Ctrl+Enter to open it beside');
      await side.until("docEl.innerText.includes('Second line')");
      await side.click('#look-close');
      await main.until("beside.path === null && $('beside').hidden", 'it to close');

      // A path goes on in the Open panel.
      await main.key('Ctrl+o');
      await main.until("$('quick-dialog').open");
      await main.type('C');
      await main.type(':');
      const picker = await pageAt(/picker\/index\.html/);
      await picker.until("document.visibilityState === 'visible' && $('path').value === 'C:' && document.querySelectorAll('#list li').length > 0", 'what is on the drive');
      await picker.key('Escape');
      await main.until("!$('quick-dialog').open");
    },

    'the tools fit the file, also in a narrow window': async () => {
      const tools = () => main.js("[...document.querySelectorAll('#tools button')].filter((b) => b.offsetParent).map((b) => b.id.replace('btn-', '')).join()");
      for (const [name, has] of [['report.docx', 'mark,read,smaller,fit,larger,beside,find,more'], ['paper.pdf', 'edit,sign-pdf,read,page,smaller,fit,larger,beside,find,more'], ['picture.png', 'mark,smaller,fit,larger,turn,beside,more'], ['book.xlsx', 'usual,smaller,fit,larger,beside,find,more'], ['notes.txt', 'edit,read,smaller,fit,larger,beside,find,more'], ['clip.mp4', 'usual,beside,more']]) {
        if (!fs.existsSync(path.join(docs, name))) continue;
        await open(name);
        assert.equal(await tools(), has, name);
      }
      await open('paper.pdf');
      await main.js("document.querySelector('.pane').style.maxWidth = '360px'");
      await wait(300);
      const lies = () => main.js("(() => { const b = [...document.querySelectorAll('#tools button')].filter((x) => x.offsetParent).map((x) => x.getBoundingClientRect()); return b.some((r, i) => i && Math.abs(r.top - b[i - 1].top) < 8 && r.left < b[i - 1].right - 1) || b.some((r) => r.height > 34); })()");
      assert(!(await lies()), 'none lies over another');
      // A PDF's own tools too, down to the narrowest that shows them all.
      await main.js("startPdfEdit()");
      await main.until('pdfEdit.on');
      await main.js("void addStamp({ kind: 'note', note: '' })");  // so that Save is there
      for (const width of [1121, 1100, 961, 930, 901, 900, 760, 500]) {
        await main.js(`document.querySelector('.pane').style.maxWidth = '${width}px'`);
        await wait(150);
        assert(!(await lies()), `none lies over another while editing, ${width}px wide`);
        assert(await main.js("$('btn-more').getBoundingClientRect().right <= $('tools').getBoundingClientRect().right"), `all fit in ${width}px`);
      }
      await main.js("removeStamp(state.stamps[0]), endPdfEdit(), void (document.querySelector('.pane').style.maxWidth = '')");
    },

    'a right-click on a document has a menu of its own': async () => {
      const menu = () => main.js("[...document.querySelectorAll('#page-menu button')].map((b) => b.textContent).join()");
      const word = (text) => main.js(`(() => { const w = document.createTreeWalker(docEl.querySelector('.pv-page'), NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode()) && !n.data.includes('${text}')); const r = new Range(); r.setStart(n, n.data.indexOf('${text}')); r.setEnd(n, n.data.indexOf('${text}') + ${text.length}); getSelection().removeAllRanges(); getSelection().addRange(r); })()`);
      await open('report.docx');
      await main.click('.pv-page', 0, 1, 'right');
      await main.until(shown('page-menu'));
      assert.equal(await menu(), 'Open in its usual app,Show in Explorer,Copy path');
      await main.key('Escape');
      await open('paper.pdf');
      await main.js('viewer.scrollTop = 0');
      await main.until("docEl.querySelector('.pv-page .textLayer span')", 'its text');
      await word('paper');
      await main.click('.pv-page', 0, 1, 'right');
      await main.until(shown('page-menu'));
      assert((await menu()).startsWith('Copy,Highlight,Read aloud,Open in its usual app'), await menu());
      await main.click("[...document.querySelectorAll('#page-menu button')].find((b) => b.textContent === 'Highlight')");
      await main.until("state.stamps[0]?.text === 'paper'", 'the words picked to be highlighted');
      await main.js('removeStamp(state.stamps[0])');
    },

    'the page and zoom controls are in the middle of the tools, and work': async () => {
      await open('paper.pdf');
      const mid = "(() => { const [s, p] = [$('spot'), $('tools')].map((el) => el.getBoundingClientRect()); return Math.abs(s.left + s.right - p.left - p.right); })()";
      assert(await main.js(mid) < 4, 'in the middle');
      assert(await main.js("viewer.getBoundingClientRect().top - $('tools').getBoundingClientRect().bottom < 1"), 'the page scrolls up to the tools');
      const page = () => main.js("document.getElementById('btn-page').textContent");
      const zoom = () => main.js("parseInt(document.getElementById('btn-fit').textContent)");
      await main.js('viewer.scrollTop = viewer.scrollHeight');
      await main.until("document.getElementById('btn-page').textContent === '2 / 2'");
      await main.click('#btn-page');
      assert(await main.js("updatePageIndicator(); $('btn-page').hidden"), 'the box takes its place, also while scrolling');
      await main.type('1');
      await main.key('Enter');
      await main.until("document.getElementById('btn-page').textContent === '1 / 2'", 'to be on the first page');
      const before = await zoom();
      await main.click('#btn-larger');
      assert(await zoom() > before);
      await main.click('#btn-smaller');
      await main.click('#btn-smaller');
      assert(await zoom() < before);
      await main.key('Ctrl+0');
      assert.equal(await page(), '1 / 2');
    },


    'a folder is pinned, gone to, moved into, reordered and unpinned': async () => {
      await open('notes.txt');
      const act = async (target, what) => { await main.click(target, 0, 1, 'right'); await main.click(`#folder-menu [data-do="${what}"]`); };
      const pin = (name) => `[...document.querySelectorAll('#pin-list button')].find((b) => b.querySelector('.name').textContent === '${name}')`;
      const names = () => main.js("[...document.querySelectorAll('#pin-list .name')].map((n) => n.textContent).join()");
      assert(await main.js("$('pins').hidden"), 'nothing is pinned yet');
      await act("[...document.querySelectorAll('#doc-list li.folder')].find((l) => l.title === 'more')", 'pin');
      await main.until("pins.list.length === 1 && !$('pins').hidden", 'the first pin');
      await act(top('docs'), 'pin');
      await main.until("pins.list.length === 2", 'the second pin');
      assert.equal(await names(), 'more,docs');
      const can = async (at) => { await main.click(at, 0, 1, 'right'); const all = await main.js("[...document.querySelectorAll('#folder-menu button')].filter((b) => b.offsetParent).map((b) => b.dataset.do).join()"); await main.key('Escape'); return all; };
      assert.equal(await can(pin('docs')), 'show,copy,pin', 'nothing that would move or delete it');
      assert.equal(await can(top('docs')), 'show,copy,fold,sort,pin');

      // A click lists what's in it, and leaves the file in the window alone. The pins stay where they are.
      const at = await main.js(`${pin('docs')}.getBoundingClientRect().top`);
      await main.click(pin('more'));
      await main.until(`${opened} === 'more' && ${row('item 3.txt')} && ${pin('more')}.getAttribute('aria-current') === 'true'`, 'what is in the pinned folder, under the pins');
      assert.deepEqual([await names(), await main.js(`${pin('docs')}.getBoundingClientRect().top`)], ['more,docs', at]);
      assert(await main.js("state.path.endsWith('notes.txt') && !browsing() && document.querySelectorAll('#doc-list li.top').length === 1"), 'the file stays');
      await main.click(top('more'));
      await main.until(`!(${opened})`, 'its own row to fold it');
      await main.click(pin('docs'));
      await main.until(`${opened} === 'docs' && document.querySelector('#doc-list .current')?.title.endsWith('notes.txt')`, 'the other one, with the open file');
      await main.js(`${pin('docs')}.focus()`);
      await main.key('ArrowLeft');
      assert(await main.js(`document.activeElement === ${pin('more')}`), 'the arrows go through them');
      await main.js(`document.activeElement.click()`);
      await main.until(`${opened} === 'more'`);
      await main.click(pin('more'));
      await main.until("browsing() && cards.dir.endsWith('more') && [...document.querySelectorAll('.card')].some((c) => c.title.endsWith('item 3.txt'))", 'a click on the one that is listed to show it as cards');
      await main.key('Alt+ArrowLeft');
      await showing('notes.txt');
      await main.until(`${opened} === 'docs'`, 'the list to go back too');

      const from = path.join(docs, 'people.csv'), to = path.join(docs, 'more', 'people.csv');
      await main.js(`void (moving.dragged = [${JSON.stringify(from)}])`);
      await main.drop(from, '#pin-list button');
      for (let n = 0; n < 100 && !fs.existsSync(to); n++) await wait(30);
      assert(fs.existsSync(to) && !fs.existsSync(from), 'the file dropped on the pin is in its folder');
      await main.until("document.getElementById('toast').textContent.includes('Ctrl+Z')");
      await main.js('void document.activeElement.blur()');
      fs.writeFileSync(from, 'in the way');
      await main.key('Ctrl+z');
      await main.until("$('toast').textContent.includes('already has something named')", 'why it stays');
      fs.unlinkSync(from);
      await main.key('Ctrl+z');
      for (let n = 0; n < 100 && !fs.existsSync(from); n++) await wait(30);
      assert(fs.existsSync(from) && !fs.existsSync(to), 'and back again');

      const middle = (name, by = 0) => main.js(`(() => { const r = ${pin(name)}.getBoundingClientRect(); return { x: r.left + r.width * (0.5 + ${by}), y: r.top + r.height / 2 }; })()`);
      const listedNow = await main.js(opened);
      await main.drag(await middle('docs'), await middle('more', -0.3));
      await main.until("pins.list.map(baseName).join() === 'docs,more'", 'a drag to put it first');
      assert.equal(await main.js(opened), listedNow, 'and letting go is no click');
      await main.js(`${pin('docs')}.focus()`);
      await main.key('Ctrl+ArrowRight');
      await main.until("pins.list.map(baseName).join() === 'more,docs'", 'the keys to move it too');
      assert(await main.js(`document.activeElement === ${pin('docs')}`), 'and to stay on it');
      await main.key('Ctrl+ArrowLeft');
      await main.until("pins.list.map(baseName).join() === 'docs,more'", 'and back');
      assert.equal(await names(), 'docs,more');
      await main.js(`togglePin(${JSON.stringify('C:\\Windows')})`);
      assert.equal(await main.js("$('toast').textContent"), 'Paperview can only open files in folders you opened.');
      assert.deepEqual(JSON.parse(fs.readFileSync(path.join(docs, '..', 'settings', 'pins.json'))).map((p) => path.basename(p)), ['docs', 'more']);

      await main.js(`focusRow(tree.rows.findIndex((r) => r.path?.endsWith('notes.txt')))`);
      await main.key('Ctrl+m');
      const picker = await pageAt(/picker\/index\.html/);
      await picker.until("document.visibilityState === 'visible' && document.querySelector('#list li')?.textContent.includes('more')", 'the pins first in Move to');
      assert.equal(await picker.js("document.querySelector('#list .label').textContent"), 'more', 'not the folder it is in already');
      await picker.key('Escape');

      await act(pin('more'), 'pin');
      await main.until("pins.list.length === 1 && document.querySelectorAll('#pin-list li').length === 1", 'a pin to go');
      await act(pin('docs'), 'pin');
      await main.until("pins.list.length === 0 && $('pins').hidden", 'the other');
      assert.equal(await main.js(opened), 'docs', 'the open folder stays listed');
    },

    'every way to look for a file leads to Quick open': async () => {
      const opened = async (how) => {
        await main.until("document.getElementById('quick-dialog').open && document.activeElement.id === 'quick-input'", how);
        assert.equal(await main.js("document.getElementById('quick-input').placeholder"), 'Find a file in docs');
      };
      await main.click('#btn-search');
      await opened('the icon');
      await main.key('Escape');
      await main.key('Ctrl+Shift+f');
      await main.key('Escape');
      await main.key('Ctrl+g');
      await main.until('browsing()');
      await main.key('Ctrl+f');
      await opened('Ctrl+F in a folder');
      assert(await main.js("for (const q of ['item', 'item mo', 'item more 5']) { $('quick-input').value = q; fillQuick(); } quick.items[0].path.endsWith('item 5.txt')"), 'words in any order, letter by letter');
      await main.js("$('quick-input').value = ''; fillQuick()");
      await main.type('item 5');
      await main.until("document.querySelector('#quick-list li')?.textContent.includes('item 5')", 'the file');
      await main.key('Enter');
      await showing('item 5.txt');
      assert.equal(await main.js("document.querySelector('#doc-list .current .name').textContent"), 'item 5', 'the list shows where it is');
    },

    'the search lists the folders right here before anything is typed, and goes into them': async () => {
      const listedNow = () => main.js("quick.items.filter((it) => it.here).map((it) => baseName(it.folder)).join()");
      fs.mkdirSync(path.join(docs, 'more', 'deeper'), { recursive: true });
      fs.mkdirSync(path.join(docs, 'empty one'));
      try {
        await open('people.csv');
        await open('notes.txt');
        await main.key('Ctrl+o');
        await main.until("quick.items.some((it) => it.here)", 'the folders');
        assert.equal(await listedNow(), 'aloud,empty one,more', 'also one with no files');
        assert.equal(await main.js("baseName(quick.items[quick.pick].path)"), 'people.csv', 'after the last files, the first of which is picked');
        await main.type('mor');
        await main.until("quick.items[0]?.here && baseName(quick.items[0].folder) === 'more'", 'the folder by its name');
        await main.key('Enter');
        await main.until("browsing() && cards.dir.endsWith('more')", 'what is in it');
        await main.key('Ctrl+o');
        await main.until("quick.items.filter((it) => it.here).length === 1 && baseName(quick.items.find((it) => it.here).folder) === 'deeper'", 'the ones in there');
        await main.click("[...document.querySelectorAll('#quick-list li')].find((li) => li.querySelector('.qname').textContent === 'deeper')");
        await main.until("cards.dir.endsWith('deeper')");
        await main.key('Ctrl+o');
        await main.until("quick.items.some((it) => it.here)");
        assert.equal(await listedNow(), 'aloud,empty one,more', 'and those of the open folder where there are none');
        await main.key('Escape');
        for (let i = 0; i < 20; i++) fs.mkdirSync(path.join(docs, 'more', `many ${i}`));
        await main.js(`showFolder(${JSON.stringify(path.join(docs, 'more'))})`);
        await main.until("browsing() && cards.dir.endsWith('more')");
        await main.key('Ctrl+o');
        await main.until("quick.items.filter((it) => it.here).length === 21", 'many folders');
        const under = await main.js(`(() => {
          const rows = [...$('quick-list').children], foot = rows.at(-1), hidden = [];
          for (quick.pick = 0; quick.pick < rows.length - 1; quick.pick++) {
            markQuick();
            if (rows[quick.pick].getBoundingClientRect().bottom > foot.getBoundingClientRect().top) hidden.push(quick.pick);
          }
          return hidden.join();
        })()`);
        assert.equal(under, '', 'no picked row is hidden behind the last one, which stays in view');
        await main.key('Escape');
      } finally {
        await goTo(docs);
        await open('notes.txt');
        for (const dir of ['more/deeper', 'empty one', ...Array.from({ length: 20 }, (_, i) => `more/many ${i}`)]) fs.rmSync(path.join(docs, dir), { recursive: true, force: true });
      }
    },

    'the Open panel opens over the window and closes': async () => {
      await main.js('openPicker()');
      const picker = await pageAt(/picker\/index\.html/);
      await panelShows(true);
      await picker.until('document.body.innerText.length > 20');
      await picker.key('Escape');
      await panelShows(false);
    },

    'files are read aloud, without what is not worth hearing': async () => {
      const heard = () => main.js("sentencesToRead(null).map((s) => s.text)");
      await openAt(path.join(docs, 'aloud', 'story.md'));
      assert.deepEqual(await heard(), ['The plan', 'Dr. Lee went home.', 'It rained.', 'Buy milk', 'Call Ada today']);
      await openAt(path.join(docs, 'aloud', 'wrapped.txt'));
      assert.deepEqual(await heard(), ['This line is long enough that it was only broken to keep it short.', 'A second sentence follows it on the same line here.', 'Title', 'Next']);
      await openAt(path.join(docs, 'aloud', 'long.pdf'));
      await main.js('state.view.ensureText()');
      assert.deepEqual(await heard(), ['Foreword', 'Vectors', 'A vector has a length and a direction.', 'The sum of two vectors is a vector too, and that goes on over the page.', 'The end.']);
      await open('report.docx');
      assert.deepEqual(await heard(), ['Quarterly report', 'Sales went up in the spring.', 'Signature:']);
    },

    'reading aloud plays, follows along, and changes speed': async () => {
      await openAt(path.join(docs, 'aloud', 'story.md'));
      const marked = (name) => `[...(CSS.highlights.get('${name}') || [])].join('')`;
      await main.key('Ctrl+Shift+U');
      await main.until(`${shown('read-bar')} && ${marked('reading')} === 'The plan' && player.currentTime > 0`, 'the first sentence to play');
      await main.until(marked('reading-word'), 'the word to be marked');
      await main.key('Ctrl+ArrowRight');
      await main.until(`${marked('reading')} === 'Dr. Lee went home.' && player.currentTime > 0`, 'the next sentence to play');
      await main.key(' ');
      await main.until('player.paused');
      await main.key('Ctrl+ArrowUp');
      assert.deepEqual(await main.js("[player.playbackRate, player.preservesPitch, document.getElementById('read-rate').textContent]"), [1.1, true, '1.1×']);
      await main.key(' ');
      await main.until(`${marked('reading')} === 'It rained.'`, 'it to go on by itself');
      assert.equal(await main.js('player.playbackRate'), 1.1, 'as fast as the one before');
      await main.click("[...document.querySelectorAll('#doc li')].find((li) => li.textContent === 'Buy milk')");
      await main.until(`${marked('reading')} === 'Buy milk'`, 'a click to move it');
      await main.key('Escape');
      assert(!(await main.js(shown('read-bar'))));
      assert.equal(await main.js(marked('reading')), '');
      await main.js("getSelection().selectAllChildren(document.querySelector('#doc strong'))");
      await main.key('Ctrl+Shift+U');
      await main.until(`${marked('reading')} === 'Ada' && player.currentTime > 0`, 'only the selection to be read');
      await open('people.csv');
      assert(!(await main.js(shown('read-bar'))) && await main.js('player.paused'), 'opening another file stops it');
    },

    'a PDF has a button to sign it, and what is not saved is said, asked about, and saved on the way out': async () => {
      const saying = () => main.js("document.getElementById('toast').textContent");
      const deck = path.join(docs, 'deck.pdf'), copy = path.join(docs, 'paper signed too.pdf');
      try {
        await open('paper.pdf');
        await main.click('#btn-sign-pdf');
        await main.until("pdfEdit.on && $('sign-dialog').open", 'the signature window, over the tools');
        await main.key('Escape');
        await clickAt(await emptySpot());
        await main.until('document.activeElement.isContentEditable');
        await main.type('Ada');
        await main.key('Escape');
        await main.click('#pdf-done');
        assert((await saying()).startsWith('Not saved yet'), await saying());
        assert(await main.js(shown('btn-save')), 'Save stays');

        await main.js('answer = false');
        await main.click(row('people.csv'));
        await main.until('questions.length === 1', 'the question');
        assert(await main.js("state.path.endsWith('paper.pdf') && state.stamps.length === 1"), 'Cancel stays');
        await main.js("answer = 'save'");
        await main.click(row('people.csv'));
        await main.until('questions.length === 2 && questions[1]');
        assert(await main.js("state.path.endsWith('paper.pdf') && state.stamps.length === 1"), 'as does not saying where');
        assert.equal(asked.splice(0).length, 1);
        saveAs('paper signed too.pdf');
        await main.click(row('people.csv'));
        await showing('people.csv');
        await main.until("document.getElementById('toast').textContent.startsWith('Saved paper signed too.pdf in docs')", 'where the copy is');
        assert(fs.existsSync(copy) && await main.js('state.stamps.length') === 0);
        await main.js('answer = true, questions = []');

        // Slides are saved as a PDF.
        await open('deck.pptx');
        await mark('#btn-text');
        await main.until('document.activeElement.isContentEditable');
        await main.type('Seen');
        await main.key('Escape');
        assert.equal(await main.js("$('btn-save').textContent"), 'Save as PDF…');
        saveAs('deck.pdf');
        await main.click('#btn-save');
        await main.until("document.getElementById('toast').textContent.startsWith('Saved deck.pdf in ')");
        assert(await main.js("$('btn-save').hidden && state.stamps.length === 1"), 'what was added still shows');
        await open('people.csv');
        assert.equal(await main.js('questions.length'), 0, 'and is saved');
      } finally {
        await main.js('answer = true, questions = []');
        await open('people.csv');
        for (const f of [deck, copy]) fs.rmSync(f, { force: true });
      }
    },

    'files in Arabic and Chinese read as they should': async () => {
      const cp = { ا: 0xc7, ل: 0xe1, س: 0xd3, م: 0xe3, د: 0xcf, ي: 0xed, ن: 0xe4, ة: 0xc9, ح: 0xcd, ر: 0xd1, ض: 0xd6, '\n': 10, ',': 44 };
      const csv = path.join(docs, 'arabic.csv'), md = path.join(docs, 'arabic.md'), zh = path.join(docs, '报告.txt'), xlsx = path.join(docs, 'arabic.xlsx');
      try {
        fs.writeFileSync(csv, Buffer.from([...'الاسم,المدينة\nمحمد,الرياض'].map((c) => cp[c])));
        await openAt(csv);
        await says('المدينة');
        fs.writeFileSync(md, '# تقرير\n\nقال محمَّد: مرحبا.\n\n- أول\n- ثان\n\nOK then.\n');
        await openAt(md);
        await says('OK then.');
        const sides = await main.js("[...docEl.querySelectorAll('p')].map((p) => { const r = new Range(); r.selectNodeContents(p); const a = r.getBoundingClientRect(), b = p.getBoundingClientRect(); return b.right - a.right < a.left - b.left ? 'right' : 'left'; })");
        assert.deepEqual([sides, await main.js("getComputedStyle(docEl.querySelector('ul')).direction")], [['right', 'left'], 'rtl']);
        await main.key('Ctrl+f');
        await main.type('محمد');
        await main.until(`${count} === '1 of 1'`, 'the name, written without its signs');
        await main.key('Escape');
        await main.key('Ctrl+Shift+U');
        await main.until("document.getElementById('toast').textContent.startsWith('Read aloud only speaks English')");
        // An Arabic keyboard gives another letter for F.
        await main.js("document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ب', code: 'KeyF', ctrlKey: true, bubbles: true, cancelable: true }))");
        await main.until("!$('find-bar').hidden", 'Find on an Arabic keyboard');
        await main.key('Escape');
        fs.writeFileSync(zh, Buffer.from('d5e2cac7d2bbb7ddb1a8b8e6a1a3cffacadbc7e9bff6babca1a3', 'hex'));
        await openAt(zh);
        await says('这是一份报告');
        const made = await main.js("(async () => { const X = await import(NODE_MODULES + 'xlsx/xlsx.mjs'); const ws = X.utils.aoa_to_sheet([[46384, 46384, 46384]]); ws.A1.z = '[$-2000401]0'; ws.B1.z = '[$-ar-SA]#,##0'; ws.C1.z = '[$-1170000]dd/mm/yyyy'; const wb = X.utils.book_new(ws, 'A'); return [...new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' }))]; })()");
        fs.writeFileSync(xlsx, Buffer.from(made));
        await openAt(xlsx);
        await main.until("docEl.querySelectorAll('.sheet-rows td').length >= 3");
        assert.deepEqual(await main.js("[...docEl.querySelectorAll('.sheet-rows td')].slice(0, 3).map((c) => c.textContent)"), ['46384', '46,384', '19/07/1448']);
      } finally {
        await open('people.csv');
        for (const f of [csv, md, zh, xlsx]) fs.rmSync(f, { force: true });
      }
    },

    'closing a file with unsaved text asks first': async () => {
      await open('report.docx');
      await mark('#btn-text');
      await main.until('document.activeElement.isContentEditable');
      await main.type('Not saved');
      await main.key('Escape');
      await main.js('answer = false');
      await main.click(row('people.csv'));
      await main.until('questions.length === 1', 'the question');
      assert(await main.js("document.title.startsWith('report.docx')"));
      assert.equal(await main.js("document.querySelectorAll('.stamp').length"), 1);
      await main.js('answer = true');
      await open('people.csv');
      assert.equal(await main.js('questions.splice(0).length'), 2);
    },

    'a Git folder shows what changed since the last commit': async () => {
      const list = () => main.js("[...document.querySelectorAll('#doc-list li.file')].map((b) => baseName(b.dataset.drag) + ' ' + b.querySelector('.letter').textContent)");
      const changed = (name) => `[...document.querySelectorAll('#doc-list li.file')].find((b) => b.dataset.drag.endsWith(${JSON.stringify(name)}))`;
      const lines = (which) => main.js(`[...document.querySelectorAll('.pv-changes .line.${which}')].map((l) => l.dataset.n + ' ' + l.textContent)`);
      await open('people.csv');
      assert(await main.js("!document.querySelector('.repo-changes')"), 'nothing outside a repository');
      await main.drop(repo, '.pane');
      await main.until("document.querySelector('#doc-list li.top .repo-changes')?.textContent === '4'", 'the number of changes');
      // Git failing once takes nothing away.
      const head = path.join(repo, '.git', 'HEAD'), was = fs.readFileSync(head);
      fs.writeFileSync(head, 'nothing Git knows');
      await main.js('askRepo(changes.here, true)');
      fs.writeFileSync(head, was);
      assert.equal(await main.js('changes.repos.get(changes.here)?.files.length'), 4);
      // In the file list: colours, and a button for the open file.
      const marks = () => main.js("Object.fromEntries([...document.querySelectorAll('#doc-list li:not(.top)')].map((li) => [li.querySelector('.name').textContent, (li.dataset.change || '') + ' ' + (li.querySelector('.letter')?.textContent || '')]))");
      assert.deepEqual(await marks(), { code: 'edited ', app: 'edited M', fresh: 'new U', logo: 'edited M', same: ' ' });
      await open('app.js');
      assert(!(await main.js("Boolean(document.querySelector('.pv-changes'))")), 'the file itself shows first');
      await more('#btn-diff');
      await main.until("document.querySelector('.pv-changes') && $('btn-diff').hidden && $('bar-says').textContent === 'Changed since the last commit'", 'what changed in it');
      const steps = Number((await main.js("$('compare-count').textContent")).split(' ')[0]);
      await main.click('#compare-next');
      assert.deepEqual(await main.js("[$('compare-count').textContent, document.querySelectorAll('.row.here').length > 0]"), [`1 of ${steps}`, true], 'the arrows go through them');
      await main.click('#bar-close');
      await main.until("!document.querySelector('.pv-changes') && !$('btn-diff').hidden", 'the file again');

      await main.click('.repo-changes');
      await main.until("document.querySelector('.pv-changes')", 'what changed in the open file');
      assert.deepEqual(await list(), ['app.js M', 'fresh.md U', 'gone.txt D', 'logo.png M']);
      assert.deepEqual([await lines('gone'), await lines('fresh')], [['30 const n30 = 30;'], ['30 const n30 = 3000;']]);
      assert.equal(await main.js("CSS.highlights.get('diff-ins')?.size"), 1, 'the word that changed is marked');
      const drawn = await main.js("document.querySelectorAll('.pv-changes .row').length");
      await main.click('.change-more');
      assert.equal(await main.js("document.querySelectorAll('.pv-changes .row').length"), drawn + 26, 'the lines folded away');

      await main.key('Alt+ArrowDown');
      await showing('fresh.md');
      await says('Fresh');
      await main.click(changed('gone.txt'));
      await showing('gone.txt');
      assert.deepEqual(await lines('gone'), ['1 It was here']);
      assert(await main.js("document.getElementById('btn-edit').hidden"), 'what is gone can\'t be edited');
      await main.click(changed('logo.png'));
      await main.until("[...document.querySelectorAll('.pv-compare .pv-column-head')].map((h) => h.textContent).join() === 'Before,Now'", 'both pictures');

      const same = await main.js("(async () => { const host = document.createElement('div'), text = new TextEncoder().encode('Same'); changes.marks.set('moved.md', { letter: 'R' }); try { (await renderChanges(text, text, host, 'moved.md')).cleanup(); } finally { changes.marks.delete('moved.md'); } return host.querySelector('.change-same').textContent; })()");
      assert.equal(same, 'The text is the same. The file was renamed or moved.');

      // Another program saves a file: coming back to the window shows it.
      fs.writeFileSync(path.join(repo, 'same.txt'), 'Not the same\n');
      fs.writeFileSync(path.join(repo, 'gone.txt'), 'It was here\n');
      await wait(2100);
      await main.js('followChanges(true)');
      assert.deepEqual(await list(), ['app.js M', 'fresh.md U', 'logo.png M', 'same.txt M']);
      await main.click(changed('app.js'));
      await showing('app.js');
      await main.click('#doc-list li.top');
      await main.until("!document.querySelector('.pv-changes') && document.querySelector('.pv-text pre')?.textContent.includes('3000')", 'the whole file again');
      assert(await main.js('!changesListed() && tree.rows.length > 4'), 'every file is listed again');
    },

    'searching inside files in WSL finds what is there, whatever the file is like': async () => {
      const many = path.join(repo, 'many');
      fs.mkdirSync(many);
      const files = Object.entries({
        ...Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`plain ${i}.txt`, 'nothing here\n'])),
        'windows.log': 'one\r\ntwo\r\nthe NEEDLE is here\r\nneedle needle\r\n',
        "it's $HOME `x`.json": '{"a":"needle"}',
        'café.md': 'Crème needle BRÛLÉE\n',
        'arabic.txt': 'هل توجد بيانات needle\n',
        'odd.txt': '$HOME\n-e needle\na.b\n',
        'wide.txt': Buffer.from('\ufeffa Needle in UTF-16\n', 'utf16le'),
        'program.bin': Buffer.from('MZ\0\0needle'),
        'big.log': 'a line of text\n'.repeat(200000) + 'needle at the end\n',
      }).map(([name, data]) => { fs.writeFileSync(path.join(many, name), data); return path.join(many, name); });
      const find = async (q) => (await main.js(`window.api.searchText(${JSON.stringify(files)}, ${JSON.stringify(q)})`)).map((f) => [path.basename(f.path), f.lines.map((l) => l.line).join()]);
      try {
        assert.deepEqual(await find('needle'), [['windows.log', '3,4'], ["it's $HOME `x`.json", '1'], ['café.md', '1'], ['arabic.txt', '1'], ['odd.txt', '2'], ['wide.txt', '1'], ['big.log', '200001']]);
        assert.deepEqual(await find('brûlée'), [['café.md', '1']], 'accents in either case');
        assert.deepEqual(await find('بيانات'), [['arabic.txt', '1']]);
        for (const [q, name, line] of [['$HOME', 'odd.txt', '1'], ['-e needle', 'odd.txt', '2'], ['a.b', 'odd.txt', '3'], ['"needle"', "it's $HOME `x`.json", '1']]) assert.deepEqual(await find(q), [[name, line]], q);
      } finally {
        fs.rmSync(many, { recursive: true, maxRetries: 10, retryDelay: 100 });
      }
    },

    'a folder of Git folders says how many changes each has': async () => {
      const count = (name) => `[...document.querySelectorAll('#doc-list li')].find((li) => li.querySelector('.name').textContent === '${name}')?.querySelector('.repo-changes')`;
      await main.drop(path.dirname(repo), '.pane');
      await main.until(`${count('first')}?.textContent === '4' && changes.repos.size === 2`, 'the number on the one with changes');
      assert(await main.js(`!${count('second')} && !document.querySelector('.top .repo-changes')`), 'none on the other, or on the folder of both');
      await main.click(count('first'));
      await showing('app.js');
      assert.equal(await main.js("document.querySelectorAll('#doc-list li.file').length"), 4);
      assert.equal(await main.js("document.querySelector('#doc-list li.top .name').textContent"), 'Changes in first', 'the repository is named');
      await main.click('#doc-list li.top');
      await main.until("!document.querySelector('.pv-changes') && !changesListed()", 'the file list');
    },

    'coming back to the window shows files that came and went': async () => {
      const back = () => require('electron').BrowserWindow.getAllWindows()[0].emit('focus');
      const has = (name) => `state.files.some((f) => f.endsWith('${name}'))`;
      await main.js(`openFolder(${JSON.stringify(path.dirname(repo))})`);
      await main.until("state.root.includes('paperview-ui-repos') && listDone() && state.files.length > 5");
      fs.mkdirSync(path.join(repo, 'later', 'deep'), { recursive: true });
      fs.writeFileSync(path.join(repo, 'later', 'deep', 'came.txt'), 'Came');
      fs.unlinkSync(path.join(repo, 'same.txt'));
      await wait(2100);
      back();
      await main.until(`${has('came.txt')} && !${has('first\\\\same.txt')}`, 'the list to follow');
      assert(await main.js("state.collapsed.has('first/later') && !state.collapsed.has('first')"), 'a new folder comes folded, the others stay as they were');
      await main.js("void (document.querySelector('#doc-list li.file').kept = true)");
      await wait(2100);
      back();
      await wait(1200);
      assert(await main.js("document.querySelector('#doc-list li.file').kept === true"), 'nothing changed, so nothing is drawn again');
    },

    'news that comes while the mouse is down waits for the click': async () => {
      await main.click('.repo-changes');
      await main.until("changesListed() && document.querySelectorAll('#doc-list li.file').length > 1");
      const at = await main.js("(() => { const b = [...document.querySelectorAll('#doc-list li.file')].find((x) => x.dataset.drag.endsWith('fresh.md')).getBoundingClientRect(); return { x: b.left + 60, y: b.top + 14 }; })()");
      const mouse = (type) => main.send('Input.dispatchMouseEvent', { type, ...at, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 });
      await mouse('mousePressed');
      fs.writeFileSync(path.join(repo, 'aaa.txt'), 'Another\n');
      await main.js('void followChanges(true)');
      await wait(1500);
      await mouse('mouseReleased');
      await showing('fresh.md');
      await main.until("[...document.querySelectorAll('#doc-list li.file')].some((b) => b.dataset.drag.endsWith('aaa.txt'))", 'the news, after the click');
      await main.click('#doc-list li.top');
      await main.until('!changesListed()');
    },

    'the newest files come first, also in WSL': async () => {
      const late = new Date(Date.now() + 3600e3);
      fs.utimesSync(path.join(path.dirname(repo), 'second', 'code', 'app.js'), late, late);
      await main.click('#doc-list li.top', 0, 1, 'right');
      await main.click('#folder-menu [data-do="sort"]');
      await main.until('Object.keys(state.times).length === state.files.length', 'every file to have its time');
      await main.until("treeOf(state.files, listRoot()).order[0].endsWith('second\\\\code\\\\app.js')", 'the newest file to be first');
      await main.js("setSort('name')");
    },

    'a folder or the editor ends a presentation, as they can\'t show in one': async () => {
      await main.until("state.root?.endsWith('docs') ? listDone() : (listDone() && void openFolder(" + JSON.stringify(docs) + "))");
      for (const [key, there] of [['Ctrl+g', 'browsing()'], ['Ctrl+e', 'edit.files.has(state.path)']]) {
        await main.js(`openPath(${JSON.stringify(path.join(docs, 'notes.txt'))})`);
        await main.js('present()');
        await main.until('state.presenting');
        await main.key(key);
        await main.until(there);
        assert.equal(await main.js("state.presenting || document.body.classList.contains('presenting')"), false, key);
        if (key === 'Ctrl+e') { await main.key('Ctrl+e'); await main.until('!editActive()'); }
        await main.until('!document.fullscreenElement', 'the window to be back');
      }
      // Ended and begun again at once, the end of the first doesn't end the second.
      await main.js('present()');
      await main.until('document.fullscreenElement');
      for (const between of [0, 5, 15, 30, 60]) {
        await main.js('endPresent()');
        await wait(between);
        await main.js('present()');
        await wait(400);
        assert(await main.js('state.presenting && Boolean(document.fullscreenElement)'), `the second goes on, begun ${between} ms later`);
      }
      await main.js('document.exitFullscreen()');
      await main.until('!state.presenting', 'leaving the full screen to end it');
      await main.js('present()');
      await main.until('document.fullscreenElement');
      await main.js('endPresent()');
      await main.until('!document.fullscreenElement');
      await main.js('present()');
      await main.js('endPresent()');
      await wait(600);
      assert.equal(await main.js('Boolean(document.fullscreenElement)'), false, 'left at once, the window is not full screen either');
      assert.equal(await main.js('state.fit'), true, 'a presentation left at once changes nothing afterwards');
    },

    'a presentation goes on into the files beside it': async () => {
      const deck = path.join(docs, 'deck.pptx');
      const at = () => main.js('[state.path, pages().indexOf(visiblePage()), pages().length]');
      await openAt(deck);
      const size = await main.js('[state.zoom, state.fit]');
      await main.js('present()');
      await main.until('document.fullscreenElement');
      await main.js('showWhole(pages().at(-1))');
      await main.js('presentStep(1)');
      const [next, page] = await at();
      assert.notEqual(next, deck);
      assert.deepEqual(await main.js(`(({ zoom, fit }) => [zoom, fit])(places()[${JSON.stringify(deck)}])`), size, 'the size on the full screen is not kept');
      assert.equal(page, 0, 'the next file starts at its first page');
      await main.js('presentStep(-1)');
      assert.deepEqual(await at(), [deck, 4, 5], 'the one before at its last');
      await main.js('presentStep(1)');
      // Ended while the file is still being read, it opens as any other.
      await main.js("(() => { localStorage.removeItem('places'); const step = presentStep(-1); endPresent(); return step; })()");
      assert.deepEqual(await main.js('[state.path, state.fit]'), [deck, true]);
      await main.until('!document.fullscreenElement');
    },

    'the last of two comparisons asked for is the one that shows': async () => {
      await main.js(`openPath(${JSON.stringify(path.join(docs, 'notes.txt'))})`);
      const file = (name) => JSON.stringify(path.join(docs, name));
      await main.js(`Promise.all([compareWith(${file('people.csv')}), compareWith(${file('readme.md')})])`);
      assert.deepEqual(await main.js("[document.querySelectorAll('.pv-compare').length, document.querySelectorAll('.pv-column').length, baseName(compare.path)]"), [1, 2, 'readme.md']);
      // Another one takes the place of the one that shows.
      const long = path.join(docs, 'long.js'), longer = path.join(docs, 'longer.js'), code = Array.from({ length: 2000 }, (_, i) => `const n${i} = ${i};`);
      try {
        fs.writeFileSync(long, code.join('\n'));
        fs.writeFileSync(longer, code.map((l, i) => ([5, 900, 1900].includes(i) ? `let m${i} = 'other';` : l)).join('\n'));
        await openAt(long);
        await main.js(`compareWith(${file('readme.md')})`);
        await main.js(`compareWith(${file('longer.js')})`);
        assert.deepEqual(await main.js("[document.querySelectorAll('.pv-compare').length, document.querySelectorAll('.pv-column').length, baseName(compare.path)]"), [1, 2, 'longer.js']);
        assert.equal(await main.js("findRanges('docs / long').length"), 0, 'what is above a column is not part of the file');
        // The colours of the second file come later, and leave the marks.
        await main.until("document.querySelectorAll('.pv-other .text-block').length > 3 && [...document.querySelectorAll('.pv-other .text-block')].every((b) => b.querySelector('span'))", 'its colours');
        await main.until("compare.hunks.length > 2 && compare.hunks.every((h) => h.insRanges.every((r) => !r.collapsed && r.startContainer.isConnected))", 'its marks');
        await main.js('stepChange(-1)');
        assert.equal(await main.js("compare.index === compare.hunks.length - 1"), true, 'back from the start is the last change');
        assert.equal(await main.js('highlightOf(Array.from({ length: 200000 }, () => new StaticRange({ startContainer: document, startOffset: 0, endContainer: document, endOffset: 0 }))).size'), 200000);
        assert.equal(await main.js("olderFirst('Old reports/before.docx', 'Old reports/after.docx')"), true, 'the folder both are in says nothing');
        // Gone meanwhile, the open file is still alone again.
        fs.rmSync(long);
        await main.js('closeCompare()');
        assert.deepEqual(await main.js("[document.querySelectorAll('.pv-compare').length, docEl.querySelectorAll('.pv-page').length, docEl.textContent.includes('const n7 = 7;')]"), [0, 1, true]);
      } finally {
        await cleanUp(long, longer);
      }
    },

    'results of a search inside files don\'t replace what was typed since': async () => {
      const { ipcMain } = require('electron');
      let answer;
      const real = ipcMain._invokeHandlers.get('search-text'), read = ipcMain._invokeHandlers.get('read-ahead');
      ipcMain._invokeHandlers.set('search-text', () => new Promise((r) => (answer = r)));
      try {
        await main.key('Ctrl+o');
        await main.js("void searchInside('Second')");
        for (let i = 0; i < 100 && !answer; i++) await wait(20);
        await main.js("$('quick-input').value = 'people'; fillQuick()");
        answer([{ path: path.join(docs, 'notes.txt'), lines: [{ line: 2, before: '', match: 'Second', after: ' line' }] }]);
        await wait(400);
        assert(await main.js("quick.items[0].path.endsWith('people.csv')"), 'the files for what is typed now');
        // PDFs join one by one, and the line picked stays picked.
        const line = (n) => ({ line: n, before: '', match: 'Second', after: '' });
        ipcMain._invokeHandlers.set('search-text', async () => [{ path: path.join(docs, 'notes.txt'), lines: [line(1), line(2)] }]);
        ipcMain._invokeHandlers.set('read-ahead', async (...args) => { await wait(300); return read(...args); });
        await main.js("pdfText.clear(); void searchInside('Second')");
        await main.until("$('quick-list').textContent.includes('Still reading')");
        await main.key('ArrowDown');
        await main.until("!$('quick-list').textContent.includes('Still reading')", 'the PDFs to be read');
        assert.deepEqual(await main.js('[baseName(quick.items[quick.pick].path), quick.items[quick.pick].line.line]'), ['notes.txt', 2]);
        const six = await sixPages(), holds = () => main.js(`searchPdf(${JSON.stringify(six)}, 'Sheet 3').then((r) => r.length)`);
        assert.equal(await holds(), 1);
        fs.writeFileSync(six, fs.readFileSync(path.join(docs, 'paper.pdf')));
        assert.equal(await holds(), 0, 'written again, its text is read again');
      } finally {
        ipcMain._invokeHandlers.set('search-text', real);
        ipcMain._invokeHandlers.set('read-ahead', read);
        await main.key('Escape');
        fs.rmSync(path.join(docs, 'six.pdf'), { force: true });
      }
    },

    'a page opened, closed and opened again is there once': async () => {
      const { BrowserWindow } = require('electron');
      const views = () => BrowserWindow.getAllWindows()[0].contentView.children.length;
      await main.js(`openPath(${JSON.stringify(path.join(docs, 'notes.txt'))})`);
      await wait(300);
      const before = views();
      const page = JSON.stringify(path.join(docs, 'page.html'));
      await main.js(`Promise.all([window.api.webOpen(${page}), window.api.webClose(), window.api.webOpen(${page})]).catch(() => {})`);
      await wait(600);
      assert.equal(views(), before + 1);
      await main.js('window.api.webClose()');
      assert.equal(views(), before, 'and gone once closed');
    },

    'a folder that can\'t be read to the end is not left reading': async () => {
      const { ipcMain } = require('electron');
      const real = ipcMain._invokeHandlers.get('list-docs');
      ipcMain._invokeHandlers.set('list-docs', async () => { await wait(500); throw new Error('Gone for the test'); });
      try {
        await main.js(`openFolder(${JSON.stringify(path.join(docs, 'more'))})`);
        await wait(1000);
        assert.equal(await main.js('listDone()'), true);
      } finally {
        ipcMain._invokeHandlers.set('list-docs', real);
        await goTo(docs);
      }
    },

    'a slow folder sorted by newest lists everything in it': async () => {
      const { ipcMain } = require('electron');
      const real = ['list-docs', 'file-times', 'list-folder'].map((name) => [name, ipcMain._invokeHandlers.get(name)]);
      const later = { 'list-docs': 180, 'file-times': 600, 'list-folder': 250 };
      const all = await main.js('state.files.length');
      for (const [name, handler] of real) ipcMain._invokeHandlers.set(name, async (...args) => { await wait(later[name]); return handler(...args); });
      try {
        await main.js("state.sort = 'date'");
        await main.js(`openFolder(${JSON.stringify(docs)})`);
        await wait(1500);
        assert.deepEqual(await main.js('[state.files.length, state.listing]'), [all, 'done']);
      } finally {
        for (const [name, handler] of real) ipcMain._invokeHandlers.set(name, handler);
        await main.js("setSort('name')");
      }
    },

    'a folder hidden while the rest is being read stays hidden': async () => {
      const { ipcMain } = require('electron');
      const real = ipcMain._invokeHandlers.get('list-docs');
      ipcMain._invokeHandlers.set('list-docs', async (...args) => { const r = await real(...args); await wait(800); return r; });
      const more = "tree.rows.find((r) => r.key === 'more')";
      try {
        await main.js(`void openFolder(${JSON.stringify(docs)})`);
        await main.until(`state.listing === 'top' && Boolean(${more})`);
        await main.js(`hideFolder(${more})`);
        assert.equal(await main.js(`Boolean(${more})`), false, 'gone at once');
        await main.until('listDone()');
        assert.equal(await main.js("state.files.some((f) => f.includes('\\\\more\\\\'))"), false, 'and not back');
      } finally {
        ipcMain._invokeHandlers.set('list-docs', real);
        await main.js("localStorage.removeItem('hiddenFolders')");
        await goTo(docs);
        await main.js('leaveFolder()');
      }
    },

    'read aloud stops looking busy once it speaks': async () => {
      await main.js(`openPath(${JSON.stringify(path.join(docs, 'aloud', 'story.md'))})`);
      await main.js('readAloud()');
      await main.until('player.currentTime > 0');
      // Off to a sentence not made yet, and at once back to one that is.
      await main.js("(() => { const hold = new Promise((r) => setTimeout(r, 1500, null)); reader.made.set(3, hold); void playAt(3, true); void playAt(0, true); })()");
      await main.until("readerState() === 'speaking'");
      await wait(400);
      assert.equal(await main.js("document.getElementById('read-bar').classList.contains('waiting') && readerState() !== 'making'"), false);
      // Back past a sentence the voice has nothing for.
      await main.js('setPlaying(false); reader.made.set(1, Promise.resolve(null)); playAt(2, true)');
      await main.until("readerState() === 'paused' && reader.at === 2");
      await main.key('Ctrl+ArrowLeft');
      await main.until("readerState() === 'paused' && reader.at === 0", 'the sentence before it');
      await main.js('stopReading()');
    },

    'a click folds a folder and leaves the file open, a double-click shows what is in it': async () => {
      await goTo(docs);
      await open('notes.txt');
      const more = "[...document.querySelectorAll('#doc-list li.folder')].find((l) => l.title === 'more')";
      const isOpen = () => main.js(`${more}.getAttribute('aria-expanded') === 'true'`);
      const was = await isOpen();
      await main.click(`${more}.querySelector('.name')`);
      assert.equal(await isOpen(), !was);
      assert(await main.js("!browsing() && state.path.endsWith('notes.txt')"), 'the file stays');
      await main.click(`${more}.querySelector('.name')`);
      await wait(600);
      const at = `${more}.querySelector('.name')`;
      await main.click(at);
      await main.click(at, 0, 2);
      await main.until("browsing() && cards.dir.endsWith('more')", 'what is in it');
      assert.equal(await isOpen(), true, 'and it is open in the list');
      await main.click(top('docs'), 0, 1, 'right');
      await main.click('#folder-menu [data-do="fold"]');
      assert.equal(await main.js("document.querySelectorAll('#doc-list li.folder[aria-expanded=\"true\"]:not(.top)').length"), 0);
    },

    'each folder is found again with the same folders open': async () => {
      await main.js("state.collapsed.delete('aloud'); renderList()");
      const open = () => main.js("tree.rows.filter((r) => r.folder && r.open && !r.top).map((r) => r.key)");
      assert.deepEqual(await open(), ['aloud']);
      await goTo(path.dirname(repo));
      await goTo(docs);
      assert.deepEqual(await open(), ['aloud']);
    },

    'the folders a row is in stay at the top': async () => {
      const deep = path.join(docs, 'tall', 'inner');
      fs.mkdirSync(deep, { recursive: true });
      for (let i = 10; i < 70; i++) fs.writeFileSync(path.join(deep, `row ${i}.txt`), String(i));
      await main.key('F5');
      await main.until("state.files.some((f) => f.endsWith('row 69.txt')) && listDone()");
      await main.js("state.collapsed.clear(); renderList(); $('side-list').scrollTop = tree.rows.findIndex((r) => r.path?.endsWith('row 40.txt')) * ROW");
      const top = () => main.js("[...document.querySelectorAll('#side-parents li')].map((l) => l.querySelector('.name').textContent)");
      await main.until("document.querySelectorAll('#side-parents li').length === 3");
      const edge = await main.js("(() => { const r = $('side-list').getBoundingClientRect(); return [0.5, 3, 7].map((y) => Boolean(document.elementFromPoint(r.left + 60, r.top + y).closest('#side-parents'))); })()");
      assert.deepEqual(edge, [true, true, true], 'no row shows over them');
      assert.deepEqual(await top(), ['docs', 'tall', 'inner']);
      await main.click("document.querySelector('#side-parents li:last-child .name')");
      await main.until("tree.rows[tree.focus].key === 'tall/inner'", 'the folder itself');
      const seen = await main.js("(() => { const li = drawn.get(tree.focus), b = li.getBoundingClientRect(); return document.elementFromPoint(b.left + 40, b.top + 14)?.closest('li') === li; })()");
      assert(seen, 'it is not under the others');
      await main.js("$('side-list').scrollTop = 0");
      await main.until("document.querySelectorAll('#side-parents li').length === 0");
    },

    'several rows are picked, and deleted together': async () => {
      const at = (n) => row(`row ${n}.txt`);
      await main.js("state.collapsed.clear(); state.collapsed.add('aloud'); state.collapsed.add('more'); renderList(); $('side-list').scrollTop = 0");
      await main.click(at(10));
      await showing('row 10.txt');
      await main.click(at(12), 2);
      await main.click(at(14), 2);
      const picked = () => main.js("[...tree.picked].map(baseName)");
      assert.deepEqual(await picked(), ['row 10.txt', 'row 12.txt', 'row 14.txt'], 'Ctrl+click adds to the one clicked first');
      await main.click(at(16), 8);
      assert.deepEqual(await picked(), ['row 14.txt', 'row 15.txt', 'row 16.txt'], 'Shift+click takes the run');
      assert(await main.js("state.path.endsWith('row 10.txt')"), 'nothing opens meanwhile');
      const { shell } = require('electron');
      const binned = [], real = shell.trashItem;
      shell.trashItem = async (p) => { binned.push(path.basename(p)); fs.unlinkSync(p); };
      try {
        await main.key('Delete');
        await main.until("!state.files.some((f) => /row 1[456]/.test(f))", 'them to go');
        assert.deepEqual(binned, ['row 14.txt', 'row 15.txt', 'row 16.txt']);
        await main.until("document.getElementById('toast').textContent === 'Moved 3 items to the Recycle Bin.'");
        assert.equal(await main.js('tree.picked.size'), 0);
        // One press deletes once.
        assert.equal(await main.js(`window.api.deleteFiles([${JSON.stringify(path.join(docs, 'notes.txt'))}]).then(() => 'deleted', () => 'refused')`), 'refused');
      } finally {
        shell.trashItem = real;
      }
    },

    'in WSL deleting asks first, as there is no way back': async () => {
      const { dialog } = require('electron');
      const real = dialog.showMessageBox;
      const said = [];
      // As the keyboard sends it: only a real press may delete.
      const pressDelete = () => ['keyDown', 'keyUp'].forEach((type) => main.contents.sendInputEvent({ type, keyCode: 'Delete' }));
      let answer = 1;
      dialog.showMessageBox = async (_w, o) => { said.push(o); return { response: answer }; };
      const file = path.join(repo, "odd 'name' $(x).txt");
      fs.writeFileSync(file, 'x');
      try {
        await main.until('state.root && listDone()');
        await main.drop(path.dirname(repo), '.pane');
        await main.until("state.files.some((f) => f.includes('odd ')) && listDone()");
        const focus = () => main.js("(() => { reveal(state.files.find((f) => f.includes('odd '))); renderList(); focusRow(tree.rows.findIndex((r) => r.path?.includes('odd '))); })()");
        await focus();
        pressDelete();
        for (let i = 0; i < 200 && !said.length; i++) await wait(30);
        await wait(200);
        assert.deepEqual([fs.existsSync(file), said.map((o) => o.message), said[0]?.defaultId], [true, [`Delete "${path.basename(file)}" for good?`], 1], 'Cancel is what Enter presses');
        answer = 0;
        await focus();
        pressDelete();
        await main.until("!state.files.some((f) => f.includes('odd '))", 'it to go');
        assert.equal(fs.readdirSync(repo).filter((n) => n.startsWith('odd')).length, 0);
      } finally {
        dialog.showMessageBox = real;
      }
    },

    'files and folders are renamed in their row': async () => {
      await goTo(docs);
      await main.js("state.collapsed.delete('tall'); state.collapsed.delete('tall/inner'); renderList()");
      await main.click(row('row 20.txt'));
      await showing('row 20.txt');
      const type = async (text) => { await main.until("document.activeElement.className === 'rename-row'"); await main.js("document.activeElement.value = ''"); await main.type(text); };
      await main.key('F2');
      await type('renamed.txt');
      await main.js('renderList()');
      await main.key('Enter');
      await showing('renamed.txt');
      assert(fs.existsSync(path.join(docs, 'tall', 'inner', 'renamed.txt')));
      await main.key('F2');
      await type('nothing');
      await main.key('Escape');
      assert(await main.js("!tree.renaming && state.path.endsWith('renamed.txt') && tree.rows[tree.focus].path === state.path"), 'Esc leaves the name');
      await main.js("focusRow(tree.rows.findIndex((r) => r.key === 'tall/inner'))");
      await main.key('F2');
      await type('v1.2 notes');
      await main.key('Enter');
      await main.until("state.path.endsWith('v1.2 notes\\\\renamed.txt')", 'the open file to go with its folder');
      assert(fs.existsSync(path.join(docs, 'tall', 'v1.2 notes', 'renamed.txt')));
      assert(await main.js("tree.rows.some((r) => r.key === 'tall/v1.2 notes' && r.open)"), 'still open');
      await main.js(`showFolder(${JSON.stringify(path.join(docs, 'tall'))})`);
      await main.key('F2');
      await main.until("$('name-dialog').open");
      assert.equal(await main.js("(({ value, selectionStart, selectionEnd }) => value.slice(selectionStart, selectionEnd))($('name-input'))"), 'v1.2 notes', 'a folder has no extension');
      await main.key('Escape');
      await main.js('leaveFolder()');
    },

    'the list, the pins and undo go with what is moved or renamed': async () => {
      const at = (...parts) => path.join(docs, 'going', ...parts), q = (...parts) => JSON.stringify(at(...parts));
      const pinned = (dir) => main.until(`pins.list.length === 2 && pins.list.every((p) => baseName(dirName(p)) === '${dir}')`, `both pins in ${dir}`);
      const show = async (...parts) => { await main.js(`showFolder(${q(...parts)})`); await main.until('!cards.listing.reading'); };
      for (const name of ['project', 'a', 'b', 'to']) { fs.mkdirSync(at(name), { recursive: true }); fs.writeFileSync(at(name, 'in.txt'), name); }
      try {
        await goTo(at('project'));
        await show();
        await main.js(`renamePath(${q('project')}, 'done')`);
        assert.deepEqual(await main.js("[baseName(state.root), state.files.map(baseName).join(), document.querySelector('#doc-list li.top .name').textContent]"), ['done', 'in.txt', 'done'], 'the opened folder');
        await main.js(`setPins([${q('a')}, ${q('b')}])`);
        await show('a');
        await main.js(`moveFiles([${q('a')}, ${q('b')}], ${q('to')})`);
        await pinned('to');
        assert.equal(await main.js('cards.dir'), at('to', 'a'), 'the folder in the window');
        await main.until('!cards.listing.reading');
        await main.js(`renamePath(${q('to', 'a')}, 'first')`);
        await main.js('undoMove()');
        await pinned('going');
        assert(fs.existsSync(at('first', 'in.txt')) && fs.existsSync(at('b', 'in.txt')), 'put back under its new name');
        assert.equal(await main.js('cards.dir'), at('first'));
      } finally {
        await main.js('setPins([])');
        await goTo(docs);
        await cleanUp(at());
      }
    },

    'what is not saved on a PDF comes back after a crash': async () => {
      const { Restarts } = require(path.join(app, 'src', 'problems.js')), { next } = Restarts.prototype;
      const copies = () => { try { return fs.readdirSync(path.join(userData, 'unsaved items')); } catch { return []; } };
      const items = () => main.js('JSON.stringify(itemsNow([]))');
      const crash = async () => {
        await main.until('keeper.path === state.path', 'a copy of it');
        await wait(1500);
        main.contents.forcefullyCrashRenderer();
        await wait(300);
        for (let i = 0; i < 100 && main.contents.isLoading(); i++) await wait(50);
        await main.until("typeof state === 'object' && $('toast').textContent.endsWith('are back. Save keeps them.')", 'word that it is back');
        await answerQuestions();
      };
      // Printed by the browser, so it has a font of its own.
      const { BrowserWindow } = require('electron'), sheet = new BrowserWindow({ show: false }), deposit = path.join(docs, 'deposit.pdf');
      await sheet.loadURL('data:text/html,<p style="font: 30px Georgia">The deposit is 100 euro.</p><p style="font: 30px Georgia; margin-top: 200px">Due in May.</p>');
      fs.writeFileSync(deposit, await sheet.webContents.printToPDF({}));
      sheet.destroy();
      const six = await sixPages();
      await goTo(docs);
      Restarts.prototype.next = () => 'same';  // the test after this one is about how often it tries
      try {
        // Text that was changed, something added, and text that's still being typed.
        await openAt(deposit);
        await main.js("startPdfEdit('text')");
        await clickAt(await lineOn('deposit'));
        await main.until('document.activeElement.isContentEditable', 'the text to take typing');
        await main.js('getSelection().selectAllChildren(document.activeElement)');
        await main.type('The deposit is 110 euro.');
        await main.js("select(null); addStamp({ kind: 'image', png: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', w: 60, h: 30 }); select(null)");
        await textOnPdf();
        await main.until('document.activeElement.isContentEditable');
        await main.type('Half a sent');
        const before = await items();
        assert(before.includes('110 euro') && before.includes('Half a sent') && await main.js('usesOwn(state.stamps[0])'), 'in the font it had');
        await crash();
        assert.equal(await main.js('baseName(state.path)'), 'deposit.pdf');
        assert.equal(await items(), before);
        assert(await main.js("usesOwn(state.stamps[0]) && state.stamps[1].png.startsWith('data:image/png') && notSaved()"), 'its font too');
        const saved = saveAs('deposit kept.pdf');
        await main.click('#btn-save');
        await showing('deposit kept.pdf');
        const words = await main.js("pages()[0].pdfView.page.getTextContent().then((t) => t.items.map((i) => i.str).join(''))");
        assert(words.includes('110 euro') && words.includes('Half a sent') && !words.includes('100 euro'), words);
        assert.deepEqual(copies(), [], 'saved, the copy goes');
        fs.rmSync(saved);

        // Pages that were turned, moved and taken out, and those of another PDF.
        await openPages(six);
        await main.js(`addPdfs([${JSON.stringify(path.join(docs, 'paper.pdf'))}], 1)`);
        await main.until('pageTools.order.length === 8');
        await main.js("pickPage(4, 'only'); turnPicked(90); pickPage(5, 'only'); deletePages()");
        const order = await main.js('JSON.stringify([pageTools.order, pageTools.turns.map((t) => t || 0)])');
        await crash();
        assert.equal(await main.js('JSON.stringify([pageTools.order, pageTools.turns.map((t) => t || 0)])'), order);
        await main.key('Ctrl+z');
        await main.until('!pagesChanged()', 'Undo to take it back');
        await main.until('!keeper.path');
        for (let i = 0; i < 50 && copies().length; i++) await wait(30);
        assert.deepEqual(copies(), [], 'undone, the copy goes');
        await main.js('closePages()');

        // Let go, it's gone at once, and doesn't come back.
        await openAt(deposit);
        await main.js("void addStamp({ kind: 'note', note: 'Ask them' })");
        await main.until('keeper.path');
        await wait(300);
        assert.equal(copies().length, 1);
        await openAt(path.join(docs, 'notes.txt'));
        assert.deepEqual(await main.js('questions.splice(0)'), ['deposit.pdf']);
        await openAt(deposit);
        assert(await main.js('!notSaved()') && !copies().length);
      } finally {
        Restarts.prototype.next = next;
        await answerQuestions();
        await openAt(path.join(docs, 'notes.txt'));
        for (const p of [deposit, six]) fs.rmSync(p, { force: true });
        await main.js('rereadFolder()');
        forgive();
      }
    },

    'the editor stops, and unsaved text is still there': async () => {
      await main.until('state.root && listDone()');
      if (!(await main.js("state.root.includes('paperview-ui-repos')"))) await main.drop(path.dirname(repo), '.pane');
      await main.until("state.root.includes('paperview-ui-repos') && listDone()");
      await openAt(path.join(repo, 'fresh.md'));
      await main.key('Ctrl+e');
      const editor = await pageAt(/editor\/index\.html/);
      await editor.until("document.querySelector('.cm-content')?.textContent.includes('Fresh')");
      await editor.type('Typed before it stopped. ');
      await main.until('unsaved(state.path)');
      await wait(1500);  // a copy is kept every second
      // One more file with edits, which is gone by now.
      const { Backups } = require(path.join(app, 'src', 'editor', 'backups.js'));
      const copies = new Backups(path.join(userData, 'unsaved')), gone = path.join(repo, 'gone.md');
      await copies.keep(gone, 'Lost', '');
      editor.contents.forcefullyCrashRenderer();
      for (let i = 0; i < 100 && !editor.contents.isDestroyed(); i++) await wait(30);
      await main.until("edit.files.size === 1 && unsaved(state.path) && editActive()", 'the editor again');
      const again = await pageAt(/editor\/index\.html/);
      await again.until("document.querySelector('.cm-content')?.textContent.includes('Typed before it stopped.')", 'the text');
      await main.until("document.getElementById('toast').textContent.includes('\"fresh.md\" are back')", 'word of the one that is back');
      assert.deepEqual(asked.splice(0), ['"gone.md" can\'t be opened, and has changes you didn\'t save.']);
      await copies.drop(gone);
      forgive();
    },

    'the page stops, and starts again where it was': async () => {
      const seen = (code, what) => main.until(`typeof state === 'object' && (${code})`, what);
      const crash = async () => { main.contents.forcefullyCrashRenderer(); await wait(300); for (let i = 0; i < 100 && main.contents.isLoading(); i++) await wait(50); };
      await crash();
      await seen("state.path?.endsWith('fresh.md') && state.root?.includes('paperview-ui-repos')", 'the same folder and file');
      await seen("document.getElementById('toast').textContent.length > 0 && unsaved(state.path)", 'word of it, and the unsaved text');
      await answerQuestions();
      await main.js(`openPath(${JSON.stringify(path.join(repo, 'code', 'app.js'))})`);
      await wait(1300);
      await crash();
      await seen("state.root?.includes('paperview-ui-repos') && document.getElementById('toast').textContent.includes('\"app.js\"')", 'the folder, without the file it stopped on');
      assert.equal(await main.js("Boolean(state.path?.endsWith('app.js'))"), false);
      await answerQuestions();

      process.emit('uncaughtException', new Error('Broken for the test'));
      await seen("document.getElementById('toast').textContent.startsWith('Something went wrong')", 'plain words about an error');
      const log = fs.readFileSync(path.join(userData, 'logs', 'problems.log'), 'utf8');
      assert(log.includes('The page stopped: ') && log.includes('Error: Broken for the test\n    at '), 'both are in the log');
      forgive();
    },
  };
};
