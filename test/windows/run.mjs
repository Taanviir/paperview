// Checks that the app build-win.sh just made starts and opens files: node test/windows/run.mjs
//
// For GitHub's Windows machines, which have no WSL for test/ui, the real test. It takes no clicks.
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { makeFixtures } from '../ui/fixtures.mjs';

const program = path.join(import.meta.dirname, '..', '..', 'dist', 'win-unpacked', 'Paperview.exe');
const port = 9471;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'paperview-windows-')), docs = path.join(dir, 'docs');
fs.mkdirSync(docs);
await makeFixtures(docs);

const files = ['readme.md', 'paper.pdf', 'report.docx', 'book.xlsx', 'deck.pptx', 'picture.png'].map((f) => path.join(docs, f));
const app = spawn(program, [`--remote-debugging-port=${port}`, `--user-data-dir=${path.join(dir, 'settings')}`, files[0]], { stdio: 'ignore' });
let ended;
app.on('error', (e) => (ended = e.message)).on('exit', (code) => (ended = `it ended with ${code}`));
try {
  let page;
  for (const end = Date.now() + 60000; !page && Date.now() < end; await wait(200)) {
    assert(!ended, ended);
    page = (await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json(), () => [])).find((t) => t.url.includes('renderer/index.html'));
  }
  assert(page, 'the window did not open');
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  const answers = new Map();
  let last = 0;
  socket.onmessage = ({ data }) => { const { id, result } = JSON.parse(data); answers.get(id)?.(result); };
  const js = async (expression) => {
    const { result, exceptionDetails: wrong } = await new Promise((resolve) => {
      answers.set(++last, resolve);
      socket.send(JSON.stringify({ id: last, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
    });
    if (wrong) throw new Error(wrong.exception?.description || wrong.text);
    return result.value;
  };
  for (const file of files) {
    const open = `state.path === ${JSON.stringify(file)} && docEl.children.length > 0`;
    if (file !== files[0]) await js(`openPath(${JSON.stringify(file)})`);
    let shown;
    for (const end = Date.now() + 30000; !shown && Date.now() < end; await wait(100)) shown = await js(open).catch(() => false);
    assert(shown, `${path.basename(file)} did not open`);
    console.log(`ok - ${path.basename(file)} opens`);
  }
  socket.close();
} finally {
  app.kill();
}
