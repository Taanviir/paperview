// An agent reaches the Paperview that's open, or hears why it can't, and can have it started.
const assert = require('assert');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'paperview-link-'));
process.env.PAPERVIEW_LINK = path.join(dir, 'link.json');
const { connect, startAndConnect } = require('../src/agents/link.js');
// Node ends without an error when what it waits for never comes.
process.exitCode = 1;
(async () => {
  const put = (name, value) => fs.writeFileSync(path.join(dir, name), JSON.stringify(value));
  const why = (p) => p.then(() => 'connected', (e) => e.why);
  const pipe = path.join(dir, 'pipe'), heard = [];
  const server = net.createServer((s) => s.on('data', (d) => heard.push(String(d))));
  try {
    assert.strictEqual(await why(connect()), 'off', 'never switched on');
    put('settings.json', { on: false });
    assert.strictEqual(await why(connect()), 'off');
    put('settings.json', { on: true });
    assert.strictEqual(await why(connect()), 'closed');
    put('link.json', { pipe, key: 'k', pid: 2 ** 30 });
    assert.strictEqual(await why(connect()), 'closed', 'it crashed');
    put('link.json', { pipe, key: 'k', pid: process.pid });
    assert.strictEqual(await why(connect()), 'stuck');

    fs.rmSync(path.join(dir, 'link.json'));
    let starts = 0;
    assert.strictEqual(await why(startAndConnect(() => starts++, { tries: 2, pause: 5 })), 'closed', "it doesn't wait for ever");
    const open = () => server.listen(pipe, () => put('link.json', { pipe, key: 'k', pid: process.pid }));
    const socket = await startAndConnect(() => { starts++; setTimeout(open, 30); }, { pause: 5 });
    await new Promise((r) => setTimeout(r, 20));
    assert.deepStrictEqual([starts, heard[0]], [2, '{"key":"k"}\n']);
    socket.destroy();
    process.exitCode = 0;
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log('ok - an agent reaches Paperview, or hears why not');
})().catch((e) => { console.error(e); process.exit(1); });
