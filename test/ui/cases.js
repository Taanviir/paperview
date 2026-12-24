// What the interface tests do, in order, in one window. Each says what a person would notice.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

module.exports = ({ main, pageAt, wait, app, docs, repo, userData, answerQuestions, forgive, saveAs }) => {
  const row = (name) => `document.querySelector('#doc-list li[title$=${JSON.stringify('\\\\' + name)}]')`;
  const showing = (name) => main.until(`document.title.startsWith(${JSON.stringify(name + ' ')}) && document.getElementById('folder-view').hidden`, `${name} to open`);
  const says = (text) => main.until(`document.getElementById('doc').innerText.includes(${JSON.stringify(text)})`, `"${text}" on the page`);
  const open = async (name) => { await main.click(row(name)); await showing(name); };
  const more = async (button) => { await main.click('#btn-more'); await main.click(button); };
  const shown = (id) => `!document.getElementById('${id}').hidden`;

  // Adds text to the open file from the menu, saves a copy, and returns the copy.
  async function addTextAndSave(name) {
    await more('#btn-text');
    await main.until('document.activeElement.isContentEditable', 'the new text to take typing');
    await main.type('Signed by Ada');
    assert.equal(await main.js("document.querySelector('.stamp .text').innerText"), 'Signed by Ada');
    const target = saveAs(name);
    await main.click('#btn-save');
    await showing(name);
    assert.equal(await main.js("document.querySelectorAll('.stamp').length"), 0);
    return fs.readFileSync(target);
  }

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
      const [title, mark] = await main.js(`['#side-title', '#doc-list li.file[aria-level="1"] .kind'].map((s) => document.querySelector(s).getBoundingClientRect().left)`);
      assert(Math.abs(title - mark) < 1.5, `the folder's name starts at ${title}, its files' icons at ${mark}`);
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
      put('clip.srt', '1\r\n00:00:00,000 --> 00:01:00,000\r\nGood morning\r\n');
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
        await open('notes.txt');
        await open('long.wav');
        await main.until(`${V}.currentTime >= 25 && ${V}.currentTime < 30 && ${V}.playbackRate === 1.25`, 'the music to go on');

        await open('damaged.mp4');
        await says("Paperview can't play damaged.mp4");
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
        await open('notes.txt');
        for (const p of [small, big, odd]) fs.rmSync(p);
        await main.js('rereadFolder()');
      }
    },

    'code shows as in an editor, and Edit starts where it was read': async () => {
      const js = path.join(docs, 'more', 'code.js');
      const lines = Array.from({ length: 900 }, (_, i) => (i % 5 ? `  const n${i + 1} = ${i + 1};` : `function f${i + 1}() {`));
      lines[9] = '\tcall("' + 'long '.repeat(60) + '");';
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
        await main.key('Alt+z');
        await main.until(`${code}.classList.contains('wrapped') && viewer.scrollWidth <= viewer.clientWidth`, 'long lines wrapped');
        await main.until("document.querySelector('#doc .text-block').dataset.n.includes('10\\n\\n')", 'a wrapped line to keep one number');
        const [number, text] = await at(12);
        assert.equal(number, text, 'numbers stay beside their lines');
        await main.key('Alt+z');
        await main.until(`!${code}.classList.contains('wrapped')`);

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

    'comments on documents are in a panel over them, and move nothing': async () => {
      const claude = agent('claude-code');
      const file = (name) => path.join(docs, name);
      const pick = (words) => main.js(`(() => { const t = textUnder(docEl), i = t.text.indexOf(${JSON.stringify(words)}); getSelection().removeAllRanges(); getSelection().addRange(t.range(i, i + ${words.length})); })()`);
      const send = async (text) => {
        await main.until("document.activeElement.matches('#remarks-write textarea')", 'the box to write in');
        await main.type(text);
        await main.key('Enter');
        await main.until(`remarks.items.some((i) => i.text === ${JSON.stringify(text)} && i.marks?.length)`, 'the comment and its mark');
      };
      const listed = (n) => main.until(`!remarks.el.hidden && remarks.items.length === ${n} && remarks.items.every((i) => i.marks) && remarks.items.map((i) => ({ by: i.by?.name || 'You', text: i.text, marks: i.marks.length, place: i.el.querySelector('.remark-place').textContent }))`, `${n} comments`);
      const page = () => main.js("(({ left, top, width }) => [left, top, width].map(Math.round))(document.querySelector('.pv-page').getBoundingClientRect())");
      // Whether the open comment's mark is in view, and not under the panel.
      const clear = "(() => { const m = remarks.items.find((i) => i.id === remarks.active)?.marks[0]?.getBoundingClientRect(), p = remarks.el.getBoundingClientRect(), v = viewer.getBoundingClientRect(); return m && m.top >= v.top && m.bottom <= v.bottom && (m.right <= p.left || m.left >= p.right || m.bottom <= p.top || m.top >= p.bottom); })()";
      try {
        await main.js('window.api.agentsSwitch(true).then(() => (commenting.on = true))');

        // On words in a Word file, quoted with other spaces and another case. The page stays where it is.
        await open('report.docx');
        const before = await page();
        assert.equal(await claude.call('comment', { comments: [{ path: 'report.docx', words: 'went  UP in the\nspring', text: 'By how much?' }, { path: 'report.docx', words: 'went down', text: 'Never said.' }] }),
          'The comment is in Paperview. Not added, because it isn\'t in the file: "went down". Quote the words exactly as they are in the file, and comment again.');
        assert.deepEqual(await listed(1), [{ by: 'Claude', text: 'By how much?', marks: 1, place: '' }]);
        assert.deepEqual(await page(), before, 'nothing moved');
        assert.equal(await main.js("document.getElementById('remarks-who').textContent"), 'Claude', 'the panel is its');
        assert.equal(await main.js("findRanges('By how much').length"), 0, 'it is not part of the file');

        // The user's own, by selecting. The agent gets the words.
        await pick('Quarterly report');
        await main.js("document.dispatchEvent(new PointerEvent('pointerup', { button: 0, bubbles: true }))");
        await main.click('#hl-comment');
        await send('Which quarter?');
        assert.deepEqual((await listed(2)).map((c) => c.by), ['You', 'Claude'], 'in the order of the page');
        assert.equal(await main.js("document.getElementById('remarks-who').textContent"), 'Comments');
        assert((await claude.call('whats_open')).includes('> Quarterly report\nWhich quarter?'));
        await main.click('(remarks.items[1].el)');
        await main.until("remarks.items[1].el.getAttribute('aria-current') === 'true' && remarks.items[1].marks[0].matches('.open')", 'the comment and its mark to stand out');
        assert(await main.js(clear), 'its place is not under the panel');
        // A click on a mark finds its comment.
        const mark = await main.js("(({ left, top, width, height }) => ({ x: left + width / 2, y: top + height / 2 }))(remarks.items[0].marks[0].getBoundingClientRect())");
        await main.drag(mark, mark);
        await main.until('remarks.active === remarks.items[0].id', 'the comment of the mark');

        // The panel moves where it's dragged, and stays in the window.
        const panel = () => main.js("(({ left, top, right, bottom }) => ({ left, top, right, bottom }))(remarks.el.getBoundingClientRect())");
        const was = await panel(), grip = { x: was.left + 60, y: was.top + 16 };
        await main.drag(grip, { x: grip.x - 200, y: grip.y + 100 });
        const now = await panel();
        assert(Math.abs(was.left - now.left - 200) < 2 && Math.abs(now.top - was.top - 100) < 2, JSON.stringify([was, now]));
        await main.drag({ x: now.left + 60, y: now.top + 16 }, { x: 1190, y: 60 });
        assert((await panel()).right <= 1200);

        // Out of the way, with one button.
        await main.click('#btn-notes');
        await main.until("remarks.el.hidden && !docEl.querySelector('.mark')", 'the panel and the marks to go');
        await main.click('#btn-notes');
        await listed(2);
        await main.click('#remarks-close');
        await main.until('remarks.el.hidden');

        // A page of a PDF, and the comments saved into it as notes any reader shows.
        assert.equal(await claude.call('show_file', { path: 'paper.pdf', words: 'the paper', page: 2, comment: 'Ends here.' }), `Paperview shows ${file('paper.pdf')}, page 2.`);
        await showing('paper.pdf');
        assert.equal((await listed(1))[0].place, 'Page 2');
        assert(await main.js(clear), 'the page it is on came into view');
        saveAs('paper noted.pdf');
        await more('#btn-comments-pdf');
        await showing('paper noted.pdf');
        await main.until("docEl.querySelector('.pv-annot-tip')?.title === 'Ends here.'", 'the note in the PDF');
        assert.deepEqual(await main.js('pages()[1].pdfView.page.getAnnotations().then((l) => l.map((a) => [a.subtype, a.titleObj.str, a.contentsObj.str]))'), [['Highlight', 'Claude', 'Ends here.']]);

        // Cells, also on the sheet that doesn't show.
        await claude.call('comment', { comments: [{ path: 'book.xlsx', cell: 'B2', text: 'Up from last year.' }, { path: 'book.xlsx', cell: 'Income!B2', text: 'Before tax?' }] });
        await open('book.xlsx');
        assert.deepEqual((await listed(2)).map((c) => c.place), ['B2', 'Income B2'], 'those on the other sheet too');
        assert.equal(await main.js("document.elementsFromPoint(...(({ left, top, width, height }) => [left + width / 2, top + height / 2])(remarks.items[0].marks[0].getBoundingClientRect())).find((e) => e.matches('td')).textContent"), '1200');
        await main.click('(remarks.items[1].el)');
        await main.until("document.querySelector('.sheet-tabs [aria-selected=\"true\"]').textContent === 'Income' && remarks.items.find((i) => i.id === remarks.active)?.marks.length", 'the other sheet, and the cell');
        assert.match(await claude.call('comment', { comments: [{ path: 'book.xlsx', cell: 'much', text: 'x' }] }), /^ERROR much is not a cell/);

        // A part of a picture, drawn with the mouse.
        await open('picture.png');
        await main.key('Ctrl+Shift+M');
        const on = await main.js("(({ left, top, width, height }) => ({ left, top, width, height }))(document.querySelector('.pv-page').getBoundingClientRect())");
        await main.drag({ x: on.left + on.width * 0.25, y: on.top + on.height * 0.25 }, { x: on.left + on.width * 0.75, y: on.top + on.height * 0.5 });
        await send('Make this bigger');
        assert.match(await claude.call('whats_open'), /area x 25% y 25% width 50% height 25%\n\nMake this bigger/);

        // Slides and Markdown. A line of Markdown is the words it reads as.
        await claude.call('comment', { comments: [{ path: 'deck.pptx', words: 'Closing slide', text: 'Say thanks.' }, { path: 'readme.md', line: 3, text: 'Which ones?' }] });
        await open('deck.pptx');
        assert.equal((await listed(1))[0].place, 'Slide 2');
        await open('readme.md');
        assert.equal((await listed(1))[0].marks, 1);
        assert.equal(await main.js("getComputedStyle(remarks.items[0].marks[0]).getPropertyValue('--agent')"), '#d97757');
      } finally {
        claude.end();
        for (const f of ['report.docx', 'paper.pdf', 'book.xlsx', 'picture.png', 'deck.pptx', 'readme.md']) await main.js(`(async () => { for (const c of await window.api.commentsOf(${JSON.stringify(file(f))})) await window.api.commentRemove(c.id); })()`);
        await main.js('commenting.on = false; window.api.agentsSwitch(false)');
        fs.rmSync(file('paper noted.pdf'), { force: true });
        await open('notes.txt');
      }
    },

    'agents show files, see what is open, comment, and wait for a review': async () => {
      const code = path.join(repo, 'code', 'app.js'), plain = path.join(docs, 'more', 'plan.txt');
      fs.writeFileSync(plain, Array.from({ length: 12 }, (_, i) => `Step ${i + 1}`).join('\n') + '\n');
      const texts = "remarks.items.map((i) => i.text)";
      const writeOn = async (line, text) => {
        await main.js(`commentOn({ line: ${line}, endLine: ${line} })`);
        await main.until("document.activeElement.matches('#remarks-write textarea')", 'the box to write in');
        await main.type(text);
        await main.key('Enter');
        await main.until(`${texts}.includes(${JSON.stringify(text)})`, 'the comment');
      };
      const button = (says) => `[...document.querySelectorAll('#agent-bar button')].find((b) => b.textContent.startsWith('${says}'))`;
      const bar = (says) => main.until(`!document.getElementById('agent-bar').hidden && document.getElementById('agent-bar').innerText.replace(/\\s+/g, ' ').includes(${JSON.stringify(says)})`, `"${says}" in the bar`);
      const claude = agent('claude-code'), other = agent('Tiny Bot');
      try {
        assert.match(await claude.call('whats_open'), /^ERROR Paperview is not taking agents/, 'off to begin with');
        await main.click('#btn-more');
        await main.click('#btn-agents');
        await main.click('#agents-on');
        await main.until("document.getElementById('agents-on').getAttribute('aria-checked') === 'true' && commenting.on");
        assert.match(await main.js("document.getElementById('agents-command').textContent"), /^claude mcp add --scope user paperview -- .*wsl\/paperview'? mcp$/);
        await main.key('Escape');
        await main.until("!document.querySelector('dialog[open]')");

        // Showing a file, with a comment.
        assert.equal(await claude.call('show_file', { path: 'more/plan.txt', line: 3, comment: 'Is this <b>needed</b>?' }), `Paperview shows ${plain}:3.`);
        await showing('plan.txt');
        await main.until("remarks.items.length === 1 && remarks.items[0].marks?.length", 'its comment');
        assert.equal(await main.js("remarks.items[0].el.innerText.replace(/\\s+/g, ' ').trim()"), 'Is this <b>needed</b>? Line 3', 'as text, not as markup');
        const under = "(() => { const m = remarks.items[0].marks[0].getBoundingClientRect(), t = textUnder(docEl), i = t.text.indexOf('Step 3'), r = t.range(i, i + 6).getBoundingClientRect(); return r.top >= m.top - 1 && r.bottom <= m.bottom + 1 && m.height < 30; })()";
        assert(await main.js(under), 'its line is marked');
        assert.equal(await main.js("getComputedStyle(document.querySelector('#remarks-who .agent-mark i')).backgroundColor"), 'rgb(217, 119, 87)');
        assert.equal(await main.js("findRanges('needed').length"), 0, 'it is not part of the file');
        assert.match(await claude.call('show_file', { path: 'nothing.txt' }), /^ERROR There is no file at/);

        // It moves with its line.
        fs.writeFileSync(plain, 'New first step\n' + fs.readFileSync(plain, 'utf8'));
        await main.until("docEl.querySelector('.text-block')?.textContent.startsWith('New first')", 'the file as it is now');
        await main.until(`remarks.items[0]?.line === 4 && remarks.items[0].marks?.length && ${under}`, 'the same words to be marked');

        // What is open: the selection, and the user's own comments.
        await writeOn(6, 'Too late in the day');
        await main.js("(() => { const w = document.createTreeWalker(docEl.querySelector('pre'), NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode()) && !n.data.includes('Step 7')); const r = new Range(); r.setStart(n, n.data.indexOf('Step 7')); r.setEnd(n, n.data.indexOf('Step 8') + 6); getSelection().removeAllRanges(); getSelection().addRange(r); })()");
        const seen = await claude.call('whats_open');
        for (const part of [`Open: ${plain}`, 'Selected:8-9, from the file:', 'Step 7\nStep 8', `${plain}:6\n> Step 5\nToo late in the day`]) assert(seen.includes(part), `${part} in ${seen}`);

        // A review: it waits, shows what changed, and gets the comments back by line.
        const answer = claude.call('request_review', { message: 'Changed one number.', files: [code, plain], comments: [{ path: code, line: 30, text: 'Was 30.' }] });
        await bar('Claude Changed one number.');
        const second = other.call('request_review', { message: 'Me too.', files: [plain] });
        await bar('(1 more waiting)');
        await main.click(button('Review'));
        await main.until("state.view?.changes && document.querySelectorAll('#doc-list li.file').length === 2", 'only the files to review, beside what they were');
        await main.until("docEl.querySelector('.mark')?.closest('.line').dataset.n === '30'", 'the changed line to be marked');
        await writeOn(30, 'Why 3000?');
        await main.until("document.querySelector('.review-sign')?.textContent === '1'", 'the count beside the file');
        await main.click(button('Send back'));
        assert.equal(await answer, `The user sent it back.\n\nTheir comments:\n\n${code}:30\n> const n30 = 3000;\nWhy 3000?`);

        // The next in line, by an agent Paperview doesn't know.
        await bar('Tiny Bot Me too.');
        assert.equal(await main.js("document.querySelector('#agent-bar .agent-mark').textContent"), 'T');
        await main.click(button('Review'));
        await main.click(button('Looks good'));
        assert.equal(await second, 'The user says it looks good.');
        await main.until("document.getElementById('agent-bar').hidden && !review.now", 'the bar to go');

        // Gone, an agent leaves no question behind.
        void other.call('request_review', { message: 'Bye.', files: [plain] });
        await bar('Bye.');
        other.end();
        await main.until("document.getElementById('agent-bar').hidden", 'the bar to go with it');

        await main.js('window.api.agentsSwitch(false)');
        assert(!fs.existsSync(path.join(userData, 'agents', 'link.json')));
        assert.match(await claude.call('whats_open'), /^ERROR Paperview (was closed|is not taking agents)/);
      } finally {
        claude.end();
        other.end();
        await main.js('commenting.on = false; (async () => { for (const c of await window.api.commentsOf(' + JSON.stringify(plain) + ')) await window.api.commentRemove(c.id); })()');
        await main.js(`openFolder(${JSON.stringify(docs)})`);
        await main.until("state.root?.endsWith('docs') && listDone()");
        await open('notes.txt');
        fs.rmSync(plain);
        await main.js('rereadFolder()');
      }
    },

    'a workbook changes sheets': async () => {
      await open('book.xlsx');
      await main.click("[...document.querySelectorAll('.sheet-tabs button')].find((b) => b.textContent === 'Income')");
      await says('5400');
      assert(!(await main.js("document.getElementById('doc').innerText.includes('1200')")));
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
      const count = "document.getElementById('find-count').textContent";
      const inView = "(() => { const r = finder.ranges[finder.index]; if (!r) return false; const b = r.getBoundingClientRect(), v = viewer.getBoundingClientRect(); return b.height > 0 && b.top >= v.top && b.bottom <= v.bottom && r.toString(); })()";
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
        await open('notes.txt');
        for (const p of [csv, md]) fs.rmSync(p);
        await main.js('rereadFolder()');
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
    },

    'the arrow keys scroll a page wider than the window, and change files otherwise': async () => {
      await open('checks.xlsx');
      await main.until("document.querySelector('.sheet-rows td')?.textContent === 'Done 1/2' && viewer.scrollWidth > viewer.clientWidth + 100", 'a sheet wider than the window');
      for (let i = 0; i < 3; i++) await main.key('ArrowRight');
      await main.until('viewer.scrollLeft > 190', 'every press to scroll the sheet sideways');
      await main.js('viewer.scrollLeft = 1e6');
      await main.key('ArrowRight');
      await wait(300);
      assert.equal(await main.js("state.path.split(/[\\\\/]/).pop()"), 'checks.xlsx');
      await open('notes.txt');
      await main.key('ArrowRight');
      await main.until("!state.path.endsWith('notes.txt')", 'the next file');
    },

    'an HTML file runs as a page, and its code can be read': async () => {
      await open('page.html');
      const page = await pageAt(/page\.html/);
      await page.until("document.querySelector('h1').textContent === 'Drawn by its script'");
      await more('#btn-web');
      await says('Drawn by its script');
      await more('#btn-web');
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
      await open('paper.pdf');
      const saved = await addTextAndSave('paper signed.pdf');
      assert(saved.length > fs.statSync(path.join(docs, 'paper.pdf')).size);
      await says('Page one of the paper');
    },

    'added text can be moved with the mouse and removed': async () => {
      await open('paper.pdf');
      await more('#btn-text');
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
    },

    'a text file is edited and saved, keeping its line endings': async () => {
      await open('notes.txt');
      await main.click('#btn-edit');
      const editor = await pageAt(/editor\/index\.html/);
      await editor.click('.cm-line');
      await editor.key('Ctrl+a');
      await editor.type('Changed line');
      await main.click('#btn-edit-save');
      await main.until("document.getElementById('btn-edit-save').hidden", 'the changes to be saved');
      assert.equal(fs.readFileSync(path.join(docs, 'notes.txt'), 'utf8'), 'Changed line');
      await main.click('#btn-edit');
      await says('Changed line');
    },

    'find counts the matches': async () => {
      await open('paper.pdf');
      await main.key('Ctrl+f');
      await main.until("document.activeElement.id === 'find-input'");
      await main.type('of the paper');
      await main.until("/2/.test(document.getElementById('find-count').textContent)", 'two matches');
      await main.key('Escape');
      await main.until("document.getElementById('find-bar').hidden");
      // Asked twice at once, the second waits for the text too.
      await main.js('openPath(state.path, true)');
      assert.equal(await main.js("(state.view.ensureText(), state.view.ensureText()).then(() => findRanges('of the paper').length)"), 2);
    },

    'a large photo takes only the pixels the screen shows, until it is zoomed or saved': async () => {
      const zlib = require('zlib');
      const chunk = (type, data) => {
        const b = Buffer.alloc(data.length + 12);
        b.writeUInt32BE(data.length);
        b.write(type, 4);
        data.copy(b, 8);
        b.writeUInt32BE(zlib.crc32(b.subarray(4, data.length + 8)), data.length + 8);
        return b;
      };
      const [w, h] = [4800, 3200], head = Buffer.alloc(13);
      head.writeUInt32BE(w);
      head.writeUInt32BE(h, 4);
      head[8] = 8;  // grey
      const photo = path.join(docs, 'more', 'photo.png');
      fs.writeFileSync(photo, Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(Buffer.alloc((w + 1) * h), { level: 1 })), chunk('IEND', Buffer.alloc(0))]));
      const shownPixels = "(() => { const el = document.querySelector('.pv-image').firstElementChild; return el.tagName === 'IMG' ? el.naturalWidth : el.width; })()";
      const needed = "document.querySelector('.pv-image').getBoundingClientRect().width * devicePixelRatio";
      try {
        await main.js(`openPath(${JSON.stringify(photo)})`);
        await wait(400);
        const [has, need] = await main.js(`[${shownPixels}, ${needed}]`);
        assert(has >= need - 2 && has < need * 1.5, `${has} pixels across, where the screen shows ${need}`);
        assert.deepEqual(await main.js("(async () => { const c = await drawPicture(pages()[0], state.view, state.path, []); return [c.width, c.height]; })()"), [w, h], 'saved whole');
        await main.js('zoomTo(4)');
        await main.until(`${shownPixels} >= Math.min(${w}, ${needed} - 2)`, 'more pixels once zoomed in');
        await main.js('fit()');
        await main.until(`${shownPixels} < ${needed} * 1.5`, 'fewer again');
        assert.equal(await main.js("document.querySelector('.pv-image').childElementCount"), 1);
      } finally {
        await open('notes.txt');
        fs.rmSync(photo);
        await main.js('rereadFolder()');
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
      const count = "document.getElementById('find-count').textContent";
      const inView = "(() => { const r = finder.ranges[finder.index]; if (!r) return false; const b = r.getBoundingClientRect(), v = viewer.getBoundingClientRect(); return b.height > 0 && b.top >= v.top && b.bottom <= v.bottom && r.toString().toLowerCase(); })()";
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
        await open('notes.txt');
        fs.rmSync(long);
        await main.js('rereadFolder()');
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
      } finally {
        clipboard.write = write;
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
      const missing = await main.js("(() => { const plain = (s) => s.replace(/[\\s+]/g, ''); const all = plain(document.getElementById('keys-dialog').textContent); return [...document.querySelectorAll('.menu [data-key]')].map((b) => b.dataset.key).filter((k) => !all.includes(plain(k))); })()");
      await main.key('Escape');
      assert.deepEqual(missing, []);
    },

    'quick open finds a file by letters of its name': async () => {
      await main.key('Ctrl+p');
      await main.until("document.getElementById('quick-dialog').open");
      await main.type('peop');
      await main.until("document.querySelector('#quick-list li')?.textContent.includes('people')");
      await main.key('Enter');
      await showing('people.csv');
    },

    'the page keeps its width whether or not it scrolls, and a video gets all of it': async () => {
      const lane = () => main.js('viewer.offsetWidth - viewer.clientWidth');
      await open('people.csv');
      assert.equal(await lane(), 12, 'a short file');
      await open('paper.pdf');
      assert.equal(await lane(), 12, 'a long one');
      assert.equal(await main.js("(viewer.classList.add('playing'), viewer.offsetWidth - viewer.clientWidth)"), 0, 'a video');
      await main.js("viewer.classList.remove('playing')");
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
      await main.js("localStorage.removeItem('setUp'); void firstStart()");
      await main.until(shown('setup'));
      assert.equal(await main.js("document.querySelector('.main').inert"), true, 'the rest waits');
      await main.click('#setup-folders [data-folder="desktop"]');
      assert.equal(await main.js("[...setup.folders].join()"), 'desktop');
      await main.click('#setup-folders [data-folder="desktop"]');
      await main.click('#setup-next');
      await main.click('#setup-look [data-theme="dark"]');
      await main.until("matchMedia('(prefers-color-scheme: dark)').matches", 'the dark theme');
      await main.click('#setup-look [data-theme="system"]');
      await main.click('#setup-back');
      assert(await main.js("!document.querySelector('[data-step=folders]').hidden"), 'back to the folders');
      await main.click('#setup-next');
      await main.click('#setup-next');
      await main.until("document.getElementById('setup').hidden && !document.querySelector('.main').inert", 'the window to be there');
      await main.js('firstStart()');
      assert(await main.js("document.getElementById('setup').hidden"), 'it does not come back');
    },

    'About says which version this is, and leads through an update': async () => {
      await more('#btn-about');
      await main.until("document.getElementById('about-dialog').open");
      assert.match(await main.js("document.getElementById('about-version').textContent"), /^Version \d+\.\d+\.\d+$/);
      assert(await main.js("document.querySelectorAll('#about-news li').length > 0"), 'what is new');
      await main.js("showUpdate({ state: 'downloading', version: '9.0.0', percent: 40 })");
      assert(await main.js("document.getElementById('about-do').disabled && document.getElementById('about-update').textContent.includes('40%')"));
      await main.js("showUpdate({ state: 'ready', version: '9.0.0' })");
      assert.equal(await main.js("document.getElementById('about-do').textContent"), 'Restart to update');
      await main.key('Escape');
      await main.click('#btn-release');
      await main.until("document.getElementById('about-dialog').open", 'the button in the bar to lead there');
      await main.key('Escape');
      await main.js("showUpdate({ state: 'current' }); document.getElementById('btn-release').hidden = true");
    },

    'the signature window starts on Add signature, and the Open panel lists places': async () => {
      await open('report.docx');
      await more('#btn-sign');
      await main.until("document.getElementById('sign-dialog').open && document.activeElement.id === 'sign-place'");
      await main.key('Escape');
      await main.key('Ctrl+o');
      const picker = await pageAt(/picker\/index\.html/);
      await picker.until("document.visibilityState === 'visible' && document.querySelectorAll('#list li').length > 0", 'the panel');
      await picker.key('Escape');
    },

    'Ctrl+Tab flips between two files, unsaved edits stay marked, and Ctrl+W closes': async () => {
      await open('readme.md');
      await open('people.csv');
      await main.key('Ctrl+Tab');
      await showing('readme.md');
      await main.key('Ctrl+Tab');
      await showing('people.csv');
      await main.key('Ctrl+Tab');
      await showing('readme.md');
      await main.click('#btn-edit');
      const editor = await pageAt(/editor\/index\.html/);
      await editor.until("document.querySelector('.cm-content')?.innerText.includes('Reading list')", 'the file in the editor');
      await editor.click('.cm-line');
      await editor.type('Draft ');
      await main.until("document.querySelector('#cards-path .file.unsaved')?.textContent === 'readme.md'", 'the dot at the end of the path');
      await open('people.csv');
      assert(await main.js(`${row('readme.md')}.classList.contains('unsaved')`), 'the file is marked in the list');
      await main.key('Ctrl+p');
      await main.until("document.querySelector('#quick-list li')?.textContent.includes('readme.md') && document.querySelector('#quick-list li').textContent.includes('Not saved')", 'it comes first in Quick open');
      await main.key('Enter');
      await showing('readme.md');
      await main.click('#btn-edit-save');
      await main.until("!document.querySelector('.unsaved')", 'the marks to go once saved');
      await main.key('Ctrl+w');
      await main.until('!state.path && browsing()', 'the file to close, and its folder to show');
    },

    'the file list goes with a file opened from elsewhere, and back': async () => {
      const away = path.join(docs, '..', 'elsewhere');
      fs.mkdirSync(away);
      for (const name of ['far.txt', 'near far.txt']) fs.writeFileSync(path.join(away, name), 'From far away');
      const lists = (folder, name) => main.until(`document.getElementById('side-title').textContent === '${folder}' && Boolean(${row(name)}) && document.querySelector('#doc-list .current')?.title.endsWith('${name}')`, `the list to show ${folder}`);
      await open('notes.txt');
      await main.drop(path.join(away, 'far.txt'), '#viewer');
      await showing('far.txt');
      await lists('elsewhere', 'far.txt');
      assert(!(await main.js(row('notes.txt'))));
      await main.key('Ctrl+Tab');
      await lists('docs', 'notes.txt');
      await main.key('Ctrl+b');
      await main.key('Alt+ArrowLeft');
      await showing('far.txt');
      assert(!(await main.js('sidebarShown()')), 'a hidden list stays hidden');
      await main.key('Ctrl+b');
      await lists('elsewhere', 'far.txt');
      await main.key('Ctrl+Tab');
      await lists('docs', 'notes.txt');
    },

    'the path of the open file is in the top bar, and leads to its folders': async () => {
      const crumbs = () => main.js("[...document.querySelectorAll('#cards-path button')].slice(-2).map((b) => b.textContent)");
      await main.js(`openAndList(${JSON.stringify(path.join(docs, 'more', 'item 3.txt'))})`);
      await showing('item 3.txt');
      assert.deepEqual(await crumbs(), ['docs', 'more']);
      assert.equal(await main.js("document.querySelector('#cards-path .file').textContent"), 'item 3.txt');
      await main.click("[...document.querySelectorAll('#cards-path button')].at(-1)");
      await main.until("browsing() && cards.dir.endsWith('more')", 'the folder of the file');
      await main.click('#cards-up');
      await main.until("browsing() && cards.dir.endsWith('docs')", 'the one it is in');
      await main.key('Escape');
      await showing('item 3.txt');
      assert.deepEqual(await crumbs(), ['docs', 'more'], 'the path goes back with the file');
      await main.click("[...document.querySelectorAll('#cards-path button')].at(-2)");
      await main.until("browsing() && cards.dir.endsWith('docs')", 'a folder further up');
      await open('notes.txt');
    },

    'a folder shows as cards, which keep their size when the list closes': async () => {
      await main.click('#btn-side');
      await main.click('#btn-browse');
      await main.until(shown('folder-view'));
      const size = () => main.js("(() => { const r = document.querySelector('.card').getBoundingClientRect(); return [r.width, r.height].map(Math.round).join(' by '); })()");
      const before = await size();
      await main.key('Ctrl+b');
      await wait(400);
      assert.equal(await size(), before);
      await main.key('Ctrl+b');
      await wait(400);
      await main.click("[...document.querySelectorAll('.card.folder')].find((c) => c.title.endsWith('more'))");
      await main.click("[...document.querySelectorAll('.card')].find((c) => c.title.endsWith('item 3.txt'))");
      await showing('item 3.txt');
      await says('Item 3');
    },

    'hiding the list leaves its button where it is, and the path beside it': async () => {
      await open('notes.txt');
      const at = () => main.js("['#btn-sidebar', '#cards-up'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right) }; })");
      const shownAt = await at();
      await main.click('#btn-sidebar');
      await wait(400);
      const hiddenAt = await at();
      assert.deepEqual(hiddenAt[0], shownAt[0]);
      assert(hiddenAt[1].left >= hiddenAt[0].right && hiddenAt[1].left < 160, `the path starts at ${hiddenAt[1].left}`);
      await main.click('#btn-sidebar');
      await wait(400);
      assert.deepEqual(await at(), shownAt);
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

    'the page and zoom controls stay in the corner, and work': async () => {
      await open('paper.pdf');
      await wait(2000);
      const page = () => main.js("document.getElementById('btn-page').textContent");
      const zoom = () => main.js("parseInt(document.getElementById('btn-fit').textContent)");
      assert.equal(await main.js("getComputedStyle(document.getElementById('spot')).opacity"), '1', 'they do not fade');
      await main.js('viewer.scrollTop = viewer.scrollHeight');
      await main.until("document.getElementById('btn-page').textContent === '2 / 2'");
      await main.click('#btn-page');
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

    'a long path keeps its last folder and the file, with the rest in a menu': async () => {
      const deep = path.join(docs, 'far', 'first folder in', 'second folder in', 'third folder in', 'fourth folder in', 'last');
      fs.mkdirSync(deep, { recursive: true });
      const name = 'A rather long name for a file about very little at all, final version 3.txt';
      fs.writeFileSync(path.join(deep, name), 'deep down');
      try {
        await main.js(`openPath(${JSON.stringify(path.join(deep, name))})`);
        await says('deep down');
        const seen = await main.js("[...document.querySelectorAll('#cards-path button:not([hidden])')].map((b) => b.textContent)");
        assert.equal(seen.at(-1), 'last');
        assert(!seen.includes('far'), seen.join());
        assert(await main.js("(() => { const p = document.getElementById('cards-path'), end = p.querySelector('.end').getBoundingClientRect(); return end.right <= p.getBoundingClientRect().right + 1 && p.querySelector('.end').textContent.endsWith('.txt'); })()"), 'the ending shows');
        await main.click('#path-more');
        await main.click("[...document.querySelectorAll('#path-menu button')].find((b) => b.textContent === 'far')");
        await main.until("browsing() && cards.dir.endsWith('far')", 'the folder picked in the menu');
        await main.js('setSidebar(false)');
        assert(await main.js("document.querySelector('.brand').getBoundingClientRect().right < document.getElementById('cards-up').getBoundingClientRect().left"), 'the name stays, before the path');
        await main.js('setSidebar(true)');
      } finally {
        await open('notes.txt');
        fs.rmSync(path.join(docs, 'far'), { recursive: true, maxRetries: 10, retryDelay: 100 });
        await main.key('F5');
        await wait(300);
      }
    },

    'a folder is pinned, gone to, moved into, reordered and unpinned': async () => {
      await open('notes.txt');
      const pin = async (target) => {
        await main.click(target, 0, 1, 'right');
        await main.click('#folder-menu [data-do="pin"]');
      };
      const names = () => main.js("[...document.querySelectorAll('#pins .name')].map((n) => n.textContent)");
      assert(await main.js("document.getElementById('pins').hidden"), 'nothing shows before something is pinned');
      await pin("[...document.querySelectorAll('#doc-list li.folder')].find((l) => l.title === 'more')");
      await main.until("document.querySelectorAll('#pins button').length === 1", 'the first pin');
      await pin('#btn-side');
      await main.until("document.querySelectorAll('#pins button').length === 2", 'the second pin');
      assert.deepEqual(await names(), ['more', 'docs']);

      await main.click('#pins button:first-child');
      await main.until("!document.getElementById('folder-view').hidden && [...document.querySelectorAll('.card')].some((c) => c.title.endsWith('item 3.txt'))", 'what is in the pinned folder');
      await main.until("document.getElementById('side-title').textContent === 'more' && !tree.rows.some((r) => r.path?.endsWith('notes.txt'))", 'the file list to show the pinned folder');
      assert.equal(await main.js("[...document.querySelectorAll('#sidebar .current')].filter((e) => getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)').length"), 1, 'the folder is marked once');
      await main.key('Alt+ArrowLeft');
      await showing('notes.txt');
      await main.until("document.getElementById('side-title').textContent === 'docs' && tree.rows.some((r) => r.path?.endsWith('notes.txt'))", 'the file list to go back too');
      await main.key('Alt+ArrowRight');
      await main.until("document.getElementById('side-title').textContent === 'more' && browsing()", 'forward to the pinned folder');
      await main.click("[...document.querySelectorAll('#pins button')].find((b) => b.querySelector('.name').textContent === 'docs')");
      await main.until("document.getElementById('side-title').textContent === 'docs'", 'the other pin');
      assert(await main.js("document.querySelector('.toolbar').contains(document.getElementById('cards-path')) && document.getElementById('cards-path').innerText.endsWith('docs')"), 'the path is in the top bar');
      await main.js("void document.querySelector('#pins button').focus()");
      await main.key('ArrowRight');
      assert.equal(await main.js("document.activeElement.querySelector('.name').textContent"), 'docs', 'the arrows go along the pins');
      await main.key('ArrowDown');
      assert(await main.js("document.getElementById('doc-list').contains(document.activeElement)"), 'and down to the files');
      await open('notes.txt');

      const from = path.join(docs, 'people.csv'), to = path.join(docs, 'more', 'people.csv');
      await main.js(`void (moving.dragged = [${JSON.stringify(from)}])`);
      await main.drop(from, '#pins button:first-child');
      for (let n = 0; n < 100 && !fs.existsSync(to); n++) await wait(30);
      assert(fs.existsSync(to) && !fs.existsSync(from), 'the file dropped on the pin is in its folder');
      await main.until("document.getElementById('toast').textContent.includes('Ctrl+Z')");
      await main.js('void document.activeElement.blur()');
      await main.key('Ctrl+z');
      for (let n = 0; n < 100 && !fs.existsSync(from); n++) await wait(30);
      assert(fs.existsSync(from) && !fs.existsSync(to), 'and back again');

      const middle = (n) => main.js(`(() => { const r = document.querySelectorAll('#pins button')[${n}].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
      const [first, second] = [await middle(0), await middle(1)];
      await main.drag(first, { x: second.x + 20, y: second.y });
      await main.until("document.querySelector('#pins .name').textContent === 'docs'", 'the pins to change places');
      assert(await main.js("document.getElementById('folder-view').hidden"), 'dragging a pin does not open it');
      assert.deepEqual(JSON.parse(fs.readFileSync(path.join(docs, '..', 'settings', 'pins.json'))).map((p) => path.basename(p)), ['docs', 'more']);

      await main.js(`focusRow(tree.rows.findIndex((r) => r.path?.endsWith('notes.txt')))`);
      await main.key('Ctrl+m');
      const picker = await pageAt(/picker\/index\.html/);
      await picker.until("document.visibilityState === 'visible' && document.querySelector('#list li')?.textContent.includes('more')", 'the pins first in Move to');
      assert.equal(await picker.js("document.querySelector('#list .label').textContent"), 'more', 'not the folder it is in already');
      await picker.key('Escape');

      for (const left of [1, 0]) {
        await main.click('#pins button', 0, 1, 'right');
        await main.click('#pin-menu [data-do="pin"]');
        await main.until(`document.querySelectorAll('#pins button').length === ${left}`, 'a pin to go');
      }
      assert(await main.js("document.getElementById('pins').hidden"));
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
      await opened('Ctrl+Shift+F');
      await main.key('Escape');
      await main.key('Ctrl+g');
      await main.until('browsing()');
      await main.key('Ctrl+f');
      await opened('Ctrl+F in a folder');
      await main.type('item 5');
      await main.until("document.querySelector('#quick-list li')?.textContent.includes('item 5')", 'the file');
      await main.key('Enter');
      await showing('item 5.txt');
      assert.equal(await main.js("document.querySelector('#doc-list .current .name').textContent"), 'item 5', 'the list shows where it is');
    },

    'the Open panel opens over the window and closes': async () => {
      await main.click('#btn-side');
      await main.click('#btn-open');
      const picker = await pageAt(/picker\/index\.html/);
      await picker.until("document.visibilityState === 'visible' && document.body.innerText.length > 20");
      await picker.key('Escape');
      await main.until('document.hasFocus()');
    },

    'files are read aloud, without what is not worth hearing': async () => {
      const heard = () => main.js("sentencesToRead(null).map((s) => s.text)");
      const openAt = async (name) => { await main.js(`openPath(${JSON.stringify(path.join(docs, 'aloud', name))})`); await showing(name); };
      await openAt('story.md');
      assert.deepEqual(await heard(), ['The plan', 'Dr. Lee went home.', 'It rained.', 'Buy milk', 'Call Ada today']);
      await openAt('wrapped.txt');
      assert.deepEqual(await heard(), ['This line is long enough that it was only broken to keep it short.', 'A second sentence follows it on the same line here.', 'Title', 'Next']);
      await openAt('long.pdf');
      await main.js('state.view.ensureText()');
      assert.deepEqual(await heard(), ['Foreword', 'Vectors', 'A vector has a length and a direction.', 'The sum of two vectors is a vector too, and that goes on over the page.', 'The end.']);
      await open('report.docx');
      assert.deepEqual(await heard(), ['Quarterly report', 'Sales went up in the spring.', 'Signature:']);
    },

    'reading aloud plays, follows along, and changes speed': async () => {
      await main.js(`openPath(${JSON.stringify(path.join(docs, 'aloud', 'story.md'))})`);
      await showing('story.md');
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

    'closing a file with unsaved text asks first': async () => {
      await open('report.docx');
      await more('#btn-text');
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
      assert(await main.js("document.getElementById('btn-changes').hidden"), 'nothing outside a repository');
      await main.drop(repo, '.pane');
      await main.until("document.getElementById('btn-changes').title.startsWith('4 changes') && !document.getElementById('btn-changes').hidden", 'the number of changes');
      const amber = () => main.js("(() => { const probe = document.createElement('i'); probe.style.color = 'var(--edited)'; document.body.append(probe); const c = getComputedStyle(probe).color; probe.remove(); return getComputedStyle(document.getElementById('btn-changes')).color === c; })()");
      assert.equal(await amber(), true, 'the icon says something changed');
      // In the file list: colours, and a button for the open file.
      const marks = () => main.js("Object.fromEntries([...document.querySelectorAll('#doc-list li')].map((li) => [li.querySelector('.name').textContent, (li.dataset.change || '') + ' ' + (li.querySelector('.letter')?.textContent || '')]))");
      assert.deepEqual(await marks(), { code: 'edited ', app: 'edited M', fresh: 'new U', logo: 'edited M', same: ' ' });
      await open('app.js');
      assert(!(await main.js("Boolean(document.querySelector('.pv-changes'))")), 'the file itself shows first');
      await main.click('#btn-diff');
      await main.until("document.querySelector('.pv-changes') && document.getElementById('btn-diff').textContent === 'Show file'", 'what changed in it');
      await main.click('#btn-diff');
      await main.until("!document.querySelector('.pv-changes') && document.getElementById('btn-diff').textContent === 'Show changes'", 'the file again');

      await main.click('#btn-changes');
      await main.until("document.querySelector('.pv-changes')", 'what changed in the open file');
      assert.deepEqual(await list(), ['app.js M', 'fresh.md U', 'gone.txt D', 'logo.png M']);
      assert.deepEqual([await lines('gone'), await lines('fresh')], [['30 const n30 = 30;'], ['30 const n30 = 3000;']]);
      assert.equal(await main.js("CSS.highlights.get('diff-ins')?.size"), 1, 'the word that changed is marked');
      const drawn = await main.js("document.querySelectorAll('.pv-changes .row').length");
      await main.click('.change-more');
      assert.equal(await main.js("document.querySelectorAll('.pv-changes .row').length"), drawn + 26, 'the lines folded away');

      await main.key('ArrowRight');
      await showing('fresh.md');
      await says('Fresh');
      await main.click(changed('gone.txt'));
      await showing('gone.txt');
      assert.deepEqual(await lines('gone'), ['1 It was here']);
      assert(await main.js("document.getElementById('btn-edit').hidden"), 'what is gone can\'t be edited');
      await main.click(changed('logo.png'));
      await main.until("[...document.querySelectorAll('.pv-compare .pv-column-head')].map((h) => h.textContent).join() === 'Before,Now'", 'both pictures');

      // Another program saves a file: coming back to the window shows it.
      fs.writeFileSync(path.join(repo, 'same.txt'), 'Not the same\n');
      fs.writeFileSync(path.join(repo, 'gone.txt'), 'It was here\n');
      await wait(2100);
      await main.js('followChanges(true)');
      assert.deepEqual(await list(), ['app.js M', 'fresh.md U', 'logo.png M', 'same.txt M']);
      await main.click(changed('app.js'));
      await showing('app.js');
      await main.click('#btn-changes');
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
        'wide.txt': Buffer.from('\ufeffa Needle in UTF-16\n', 'utf16le'),
        'program.bin': Buffer.from('MZ\0\0needle'),
        'big.log': 'a line of text\n'.repeat(200000) + 'needle at the end\n',
      }).map(([name, data]) => { fs.writeFileSync(path.join(many, name), data); return path.join(many, name); });
      const find = async (q) => (await main.js(`window.api.searchText(${JSON.stringify(files)}, ${JSON.stringify(q)})`)).map((f) => [path.basename(f.path), f.lines.map((l) => l.line).join()]);
      try {
        assert.deepEqual(await find('needle'), [['windows.log', '3,4'], ["it's $HOME `x`.json", '1'], ['café.md', '1'], ['arabic.txt', '1'], ['wide.txt', '1'], ['big.log', '200001']]);
        assert.deepEqual(await find('brûlée'), [['café.md', '1']], 'accents in either case');
        assert.deepEqual(await find('بيانات'), [['arabic.txt', '1']]);
        for (const q of ['$HOME', '-e needle', '"needle"', 'a.b']) assert.deepEqual(await find(q), q === '"needle"' ? [["it's $HOME `x`.json", '1']] : [], q);
      } finally {
        fs.rmSync(many, { recursive: true, maxRetries: 10, retryDelay: 100 });
      }
    },

    'a folder of Git folders says how many changes each has': async () => {
      const count = (name) => `[...document.querySelectorAll('#doc-list li')].find((li) => li.querySelector('.name').textContent === '${name}')?.querySelector('.repo-changes')`;
      await main.drop(path.dirname(repo), '.pane');
      await main.until(`${count('first')}?.textContent === '4' && changes.repos.size === 2`, 'the number on the one with changes');
      assert(await main.js(`!${count('second')} && document.getElementById('btn-changes').hidden`), 'none on the other, or on the folder of both');
      await main.click(count('first'));
      await showing('app.js');
      assert.equal(await main.js("document.querySelectorAll('#doc-list li.file').length"), 4);
      assert.equal(await main.js("document.getElementById('side-title').textContent"), 'first', 'the repository is named');
      await main.click('#btn-changes');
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
      await main.js("void (document.querySelector('#doc-list li').kept = true)");
      await wait(2100);
      back();
      await wait(1200);
      assert(await main.js("document.querySelector('#doc-list li').kept === true"), 'nothing changed, so nothing is drawn again');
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
      await main.click('#btn-changes');
      await main.until('!changesListed()');
    },

    'the newest files come first, also in WSL': async () => {
      const late = new Date(Date.now() + 3600e3);
      fs.utimesSync(path.join(repo, 'code', 'app.js'), late, late);
      await main.js("setSort('date')");
      assert.equal(await main.js('Object.keys(state.times).length === state.files.length'), true, 'every file has its time');
      assert(await main.js("treeOf(state.files, listRoot()).order[0].endsWith('first\\\\code\\\\app.js')"), 'the newest file is first');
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
        if (key === 'Ctrl+e') await main.key('Ctrl+e');
        await main.until('!document.fullscreenElement', 'the window to be back');
      }
      await main.js('present()');
      await main.js('endPresent()');
      await wait(600);
      assert.equal(await main.js('Boolean(document.fullscreenElement)'), false, 'left at once, the window is not full screen either');
      const zoom = await main.js('state.zoom');
      await wait(400);
      assert.equal(await main.js('state.zoom'), zoom, 'a presentation left at once changes nothing afterwards');
    },

    'the last of two comparisons asked for is the one that shows': async () => {
      await main.js(`openPath(${JSON.stringify(path.join(docs, 'notes.txt'))})`);
      const file = (name) => JSON.stringify(path.join(docs, name));
      await main.js(`Promise.all([compareWith(${file('people.csv')}), compareWith(${file('readme.md')})])`);
      assert.deepEqual(await main.js("[document.querySelectorAll('.pv-compare').length, document.querySelectorAll('.pv-column').length, baseName(compare.path)]"), [1, 2, 'readme.md']);
      await main.js('closeCompare()');
    },

    'results of a search inside files don\'t replace what was typed since': async () => {
      const { ipcMain } = require('electron');
      let answer;
      const real = ipcMain._invokeHandlers.get('search-text');
      ipcMain._invokeHandlers.set('search-text', () => new Promise((r) => (answer = r)));
      try {
        await main.key('Ctrl+p');
        await main.js("void searchInside('Second')");
        for (let i = 0; i < 100 && !answer; i++) await wait(20);
        await main.js("$('quick-input').value = 'people'; fillQuick()");
        answer([{ path: path.join(docs, 'notes.txt'), lines: [{ line: 2, before: '', match: 'Second', after: ' line' }] }]);
        await wait(400);
        assert(await main.js("quick.items[0].path.endsWith('people.csv')"), 'the files for what is typed now');
      } finally {
        ipcMain._invokeHandlers.set('search-text', real);
        await main.key('Escape');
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
        await main.js(`openFolder(${JSON.stringify(path.join(docs, 'more'))}).catch(() => {})`);
        await wait(1000);
        assert.equal(await main.js('listDone()'), true);
      } finally {
        ipcMain._invokeHandlers.set('list-docs', real);
        forgive();
        await main.js(`openFolder(${JSON.stringify(docs)})`);
        await main.until('listDone()');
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

    'read aloud stops looking busy once it speaks': async () => {
      await main.js(`openPath(${JSON.stringify(path.join(docs, 'aloud', 'story.md'))})`);
      await main.js('readAloud()');
      await main.until('player.currentTime > 0');
      // Off to a sentence not made yet, and at once back to one that is.
      await main.js("(() => { const hold = new Promise((r) => setTimeout(r, 1500, null)); reader.made.set(3, hold); void playAt(3, true); void playAt(0, true); })()");
      await main.until("readerState() === 'speaking'");
      await wait(400);
      assert.equal(await main.js("document.getElementById('read-bar').classList.contains('waiting') && readerState() !== 'making'"), false);
      await main.js('stopReading()');
    },

    'a click folds a folder and leaves the file open, a double-click shows what is in it': async () => {
      await main.js(`openFolder(${JSON.stringify(docs)})`);
      await main.until("state.root.endsWith('docs') && listDone()");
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
      await main.click('#btn-collapse');
      assert.equal(await main.js("document.querySelectorAll('#doc-list li.folder[aria-expanded=\"true\"]').length"), 0);
    },

    'each folder is found again with the same folders open': async () => {
      await main.js("state.collapsed.delete('aloud'); renderList()");
      const open = () => main.js("tree.rows.filter((r) => r.folder && r.open).map((r) => r.key)");
      assert.deepEqual(await open(), ['aloud']);
      await main.js(`openFolder(${JSON.stringify(path.dirname(repo))})`);
      await main.until("state.root.includes('paperview-ui-repos') && listDone()");
      await main.js(`openFolder(${JSON.stringify(docs)})`);
      await main.until("state.root.endsWith('docs') && listDone()");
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
      await main.until("document.querySelectorAll('#side-parents li').length === 2");
      assert.deepEqual(await top(), ['tall', 'inner']);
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
        // Without a key press or click behind it, nothing is deleted.
        await wait(1600);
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
        await wait(500);
        assert.deepEqual([fs.existsSync(file), said.map((o) => o.message), said[0]?.defaultId], [true, [`Delete "${path.basename(file)}" for good?`], 1], 'Cancel is what Enter presses');
        answer = 0;
        await focus();
        pressDelete();
        await main.until("!state.files.some((f) => f.includes('odd '))", 'it to go');
        assert(!fs.existsSync(file));
        assert.equal(fs.readdirSync(repo).filter((n) => n.startsWith('odd')).length, 0);
      } finally {
        dialog.showMessageBox = real;
      }
    },

    'files and folders are renamed in their row': async () => {
      await main.js(`openFolder(${JSON.stringify(docs)})`);
      await main.until("state.root.endsWith('docs') && listDone()");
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
    },

    'the editor stops, and unsaved text is still there': async () => {
      await main.until('state.root && listDone()');
      if (!(await main.js("state.root.includes('paperview-ui-repos')"))) await main.drop(path.dirname(repo), '.pane');
      await main.until("state.root.includes('paperview-ui-repos') && listDone()");
      await main.js(`openPath(${JSON.stringify(path.join(repo, 'fresh.md'))})`);
      await showing('fresh.md');
      await main.key('Ctrl+e');
      const editor = await pageAt(/editor\/index\.html/);
      await editor.until("document.querySelector('.cm-content')?.textContent.includes('Fresh')");
      await editor.type('Typed before it stopped. ');
      await main.until('unsaved(state.path)');
      await wait(1500);  // a copy is kept every second
      editor.contents.forcefullyCrashRenderer();
      for (let i = 0; i < 100 && !editor.contents.isDestroyed(); i++) await wait(30);
      await main.until("edit.files.size === 1 && unsaved(state.path) && editActive()", 'the editor again');
      const again = await pageAt(/editor\/index\.html/);
      await again.until("document.querySelector('.cm-content')?.textContent.includes('Typed before it stopped.')", 'the text');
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
