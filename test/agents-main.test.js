// Agents over the pipe, as Paperview's main process answers them: comments, lists of files,
// and switching them on and off.
const assert = require('assert');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { standIn } = require('./electron.js');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (is) => { for (let i = 0; i < 100 && !is(); i++) await wait(10); assert(is(), String(is)); };
// Node ends without an error when what it waits for never comes.
process.exitCode = 1;
(async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'paperview-agents-')), here = process.cwd();
  const at = (...names) => path.join(base, ...names), read = (name) => JSON.parse(fs.readFileSync(at('data', 'agents', name), 'utf8'));
  try {
    for (const dir of ['data/agents', 'work', 'claude/projects', 'pi']) fs.mkdirSync(at(dir), { recursive: true });
    process.chdir(base);  // outside Windows, the pipe is a file here
    process.resourcesPath = base;
    const { app, win, sent, ask } = standIn(at('data'));
    // The first start after it was moved, with one agent that can't be reached now.
    const claude = { agent: 'claude', dir: at('claude') }, pi = { agent: 'pi', dir: at('pi') };
    process.env.PAPERVIEW_AGENTS = JSON.stringify([claude, pi]);
    fs.writeFileSync(at('pi/extensions'), 'in the way');
    const old = { on: true, places: [claude, pi], version: '1.0.0', exe: process.execPath, setup: 'before' };
    fs.writeFileSync(at('data/agents/settings.json'), JSON.stringify(old));
    let opens = 0;
    const { setupAgents, attachAgents } = require('../src/agents/main.js');
    setupAgents({ grantFile() {}, isOpened: (p) => p.startsWith('\\\\office\\'), pressed: () => true, openWindow: () => { opens++; attachAgents(win); setImmediate(() => win.webContents.emit('did-finish-load')); } });
    await until(() => read('settings.json').setup !== 'before');
    assert.deepStrictEqual(read('settings.json').places, [claude, pi]);

    // An agent's end of the pipe.
    await until(() => fs.existsSync(at('data/agents/link.json')));
    const { pipe, key } = read('link.json'), socket = net.connect(pipe), said = new Map();
    require('readline').createInterface({ input: socket }).on('line', (line) => { const m = JSON.parse(line); said.set(m.id, m); });
    const say = (m) => socket.write(JSON.stringify(m) + '\n');
    say({ key });
    let id = 0;
    const call = (tool, args) => { say({ id: ++id, tool, args }); return id; };
    const answer = async (n) => { await until(() => said.has(n)); return said.get(n); };
    const file = at('work', 'a.md'), kept = () => (fs.existsSync(at('data/agents/comments.json')) ? read('comments.json') : []);
    fs.writeFileSync(file, 'one');

    // Looking at one on a share would send its server the user's sign-in.
    for (const p of ['\\\\bad\\share\\a.md', '//bad/share/a.md', '\\\\?\\UNC\\bad\\share\\a.md']) assert.match((await answer(call('show_file', { path: p }))).error, /on another computer/, p);
    assert.match((await answer(call('show_file', { path: '\\\\office\\share\\a.md' }))).error, /no file at/, 'unless the user opened it');
    // Only for showing something is a window opened. There, it isn't offered but shown, though it has the keyboard.
    assert.match((await answer(call('whats_open', {}))).error, /no window/);
    win.isFocused = () => true;
    const first = call('show_file', { path: file }), shown = await until(() => sent.at(-1)?.[0] === 'agent-asks').then(() => sent.pop());
    assert.deepStrictEqual([opens, shown[2].ask], [1, false]);
    await ask('agent-answer', shown[1], true);
    await answer(first);
    // Nor in one that was only just started for it.
    say({ id: ++id, tool: 'show_file', started: true, args: { path: file } });
    const fresh = await until(() => sent.at(-1)?.[0] === 'agent-asks').then(() => sent.pop());
    assert.strictEqual(fresh[2].ask, false);
    await ask('agent-answer', fresh[1], true);
    win.isFocused = () => false;

    // What the page is asked, once it is.
    const asked = async () => { await until(() => sent.at(-1)?.[0] === 'agent-asks'); return sent.pop()[1]; };
    // It finds none of these.
    const comment = async (list) => {
      const n = call('comment', { comments: list.map((where) => ({ path: file, text: 'x', ...where })) });
      const question = await asked(), made = kept();
      await ask('agent-answer', question, { lost: made.map((c) => c.id) });
      return { made, ...(await answer(n)).value };
    };
    const { made: tried, count, lost } = await comment([{ page: 9 }, { words: 'gone' }, { cell: "'Cost $'!$B$4" }, { cell: "'It''s'!B4" }]);
    assert.deepStrictEqual([count, kept(), lost], [0, [], [{ place: 'page 9' }, { words: 'gone' }, { place: 'B4' }, { place: 'B4' }]]);
    assert.deepStrictEqual(tried.slice(2).map((c) => c.anchor), [{ cell: 'B4', sheet: 'Cost $' }, { cell: 'B4', sheet: "It's" }]);

    // A list of files is shown, and the agent goes on at once.
    const list = call('show_files', { files: [file, file], message: 'Done' }), listAsked = await until(() => sent.at(-1)?.[0] === 'agent-asks').then(() => sent.pop());
    assert.deepStrictEqual([listAsked[2].files, listAsked[2].message], [[file], 'Done']);
    await ask('agent-answer', listAsked[1], true);
    assert.deepStrictEqual((await answer(list)).value, { count: 1, offered: false, lost: [] });

    assert.match((await answer(call('request_review', { files: [file] }))).error, /does not know/);
    // Over what the user is reading, it's only offered.
    win.isFocused = () => true;
    const offered = call('show_file', { path: file }), what = await until(() => sent.at(-1)?.[0] === 'agent-asks').then(() => sent.pop());
    assert.strictEqual(what[2].ask, true);
    await ask('agent-answer', what[1], false);
    assert.strictEqual((await answer(offered)).value.offered, true);
    win.isFocused = () => false;

    // A file in WSL has two addresses.
    fs.writeFileSync(at('\\\\wsl.localhost\\Ubuntu\\x.md'), 'x');
    const n = call('comment', { comments: [{ path: '\\\\wsl.localhost\\Ubuntu\\x.md', text: 'x' }] });
    await ask('agent-answer', await asked(), {});
    await answer(n);
    assert.deepStrictEqual(await Promise.all(['\\\\wsl$\\ubuntu\\x.md', '\\\\wsl$\\Ubuntu\\X.md'].map(async (p) => (await ask('comments-of', p)).length)), [1, 0]);

    // Switched off while they're still being connected, they stay off.
    const plugin = at('claude/skills/paperview'), going = ask('agents-switch', true);
    assert.deepStrictEqual(await ask('agents-switch', false), { on: false, places: [] });
    await going;
    assert.deepStrictEqual([read('settings.json'), fs.existsSync(plugin)], [{ on: false }, false]);
    app.emit('will-quit');
    process.exitCode = 0;
    console.log('ok - agents comment, and show files, and are off once switched off');
  } finally {
    process.chdir(here);
    fs.rmSync(base, { recursive: true, force: true });
  }
  process.exit();
})();
