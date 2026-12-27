// Agents over the pipe, as Paperview's main process answers them: comments, reviews, what changed,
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
    const old = { on: true, places: [claude, pi], version: '1.0.0', exe: at('before', 'Paperview.exe') };
    fs.writeFileSync(at('data/agents/settings.json'), JSON.stringify(old));
    const { setupAgents, attachAgents } = require('../src/agents/main.js');
    setupAgents({ grantFile() {}, pressed: () => true, ask: async () => true, noteAs() {} });
    await until(() => read('settings.json').exe === process.execPath);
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

    // With no window to show a file in, its comment goes too.
    assert.match((await answer(call('show_file', { path: file, comment: 'Look' }))).error, /no window/);
    assert.deepStrictEqual(kept(), []);
    attachAgents(win);

    // What the page is asked, once it is.
    const asked = async () => { await until(() => sent.at(-1)?.[0] === 'agent-asks'); return sent.pop()[1]; };
    // It finds none of these.
    const comment = async (list) => {
      const n = call('comment', { comments: list.map((where) => ({ path: file, text: 'x', ...where })) });
      const question = await asked(), made = kept();
      await ask('agent-answer', question, { lost: made.map((c) => c.id) });
      return { made, ...(await answer(n)).value };
    };
    const { made, count, lost } = await comment([{ page: 9 }, { words: 'gone' }, { cell: "'Cost $'!$B$4" }, { cell: "'It''s'!B4" }]);
    assert.deepStrictEqual([count, kept(), lost], [0, [], [{ place: 'page 9' }, { words: 'gone' }, { place: 'B4' }, { place: 'B4' }]]);
    assert.deepStrictEqual(made.slice(2).map((c) => c.anchor), [{ cell: 'B4', sheet: 'Cost $' }, { cell: 'B4', sheet: "It's" }]);

    // Cancelled, a review's answer waits for the agent, also if it asked for something else meanwhile.
    const shown = () => sent.filter(([name]) => name === 'agent-review').at(-1)?.[1];
    const first = call('request_review', { files: [file] });
    await until(shown);
    await answer(call('nothing'));
    call('whats_open');
    await asked();
    say({ cancel: first });
    await wait(20);
    await ask('review-answer', shown().id, 'good');
    assert.deepStrictEqual((await answer(call('wait_for_review'))).value, { verdict: 'good' });
    assert(!said.has(first));

    // What it changed is counted until it's changed back, and listed only when asked for.
    const waiting = () => sent.filter(([name]) => name === 'agent-changed').at(-1)?.[1];
    const turn = (when) => say({ turn: when, session: 's', dir: at('work') });
    turn('start');
    await until(() => fs.readdirSync(at('data/agents/before')).length);
    await wait(20);
    fs.writeFileSync(file, 'two');
    turn('stop');
    await until(() => waiting() === 1);
    assert(!shown());
    turn('start');
    fs.writeFileSync(file, 'one');
    turn('stop');
    await until(() => waiting() === 0);
    turn('start');
    await wait(100);
    fs.writeFileSync(file, 'three');
    turn('stop');
    await until(() => waiting() === 1);
    await ask('changed-show');
    assert.deepStrictEqual([shown().message, shown().by.name, waiting()], ['changed a.md.', 'Agent', 0]);
    assert.strictEqual(String(await ask('review-before', shown().id, file)), 'one');
    await ask('review-answer', shown().id, 'closed');
    assert(!shown());

    // What the user doesn't let them do.
    assert.deepStrictEqual(await ask('agents-allow', 'look', false), { open: true, look: false, list: true });
    assert.match((await answer(call('whats_open'))).error, /has not let agents see/);
    await ask('agents-allow', 'open', false);
    const offered = call('show_file', { path: file }), what = await until(() => sent.at(-1)?.[0] === 'agent-asks').then(() => sent.pop());
    assert.strictEqual(what[2].ask, true);
    await ask('agent-answer', what[1], false);
    assert.strictEqual((await answer(offered)).value.offered, true);

    // A file in WSL has two addresses.
    fs.writeFileSync(at('\\\\wsl.localhost\\Ubuntu\\x.md'), 'x');
    const n = call('comment', { comments: [{ path: '\\\\wsl.localhost\\Ubuntu\\x.md', text: 'x' }] });
    await ask('agent-answer', await asked(), {});
    await answer(n);
    assert.deepStrictEqual(await Promise.all(['\\\\wsl$\\ubuntu\\x.md', '\\\\wsl$\\Ubuntu\\X.md'].map(async (p) => (await ask('comments-of', p)).length)), [1, 0]);

    // Switched off while they're still being connected, they stay off.
    const plugin = at('claude/skills/paperview'), going = ask('agents-switch', true);
    assert.deepStrictEqual(await ask('agents-switch', false), { on: false, may: { open: false, look: false, list: true }, places: [] });
    await going;
    assert.deepStrictEqual([read('settings.json'), fs.existsSync(plugin)], [{ may: { open: false, look: false, list: true }, on: false }, false], 'what they may do is remembered');
    app.emit('will-quit');
    process.exitCode = 0;
    console.log('ok - agents comment, ask for reviews and say what changed, and are off once switched off');
  } finally {
    process.chdir(here);
    fs.rmSync(base, { recursive: true, force: true });
  }
  process.exit();
})();
