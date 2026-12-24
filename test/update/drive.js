// Runs in Windows, as plain Node: asks the trial copy's page for things through its debugging
// port, and writes the answers to a file. Each step is [expression, seconds to wait for it].
const fs = require('fs');
const { port, steps, out } = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const answers = [];
  try {
    let page;
    for (let i = 0; i < 120 && !page; i++) {
      const all = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json(), () => []);
      page = all.find((p) => /renderer\/index\.html/.test(p.url));
      if (!page) await wait(500);
    }
    if (!page) throw new Error('its page did not open');
    const socket = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => reject(new Error('its page did not answer')); });
    let id = 0;
    const asked = new Map();
    socket.onmessage = ({ data }) => { const m = JSON.parse(data); asked.get(m.id)?.(m); };
    const evaluate = (expression) => new Promise((resolve) => {
      asked.set(++id, (m) => resolve(m.result?.exceptionDetails ? { error: m.result.exceptionDetails.exception?.description || 'failed' } : { value: m.result?.result?.value }));
      socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true, userGesture: true } }));
    });
    for (const [expression, seconds] of steps) {
      const end = Date.now() + seconds * 1000;
      let got;
      do {
        got = await evaluate(expression);
        if (got.value) break;
        await wait(300);
      } while (Date.now() < end);
      answers.push(got);
      if (seconds && !got.value) throw new Error(`waited for ${expression}: ${JSON.stringify(got)}`);
    }
    fs.writeFileSync(out, JSON.stringify({ answers }));
  } catch (e) {
    fs.writeFileSync(out, JSON.stringify({ error: e.message, answers }));
  }
  process.exit(0);
})();
