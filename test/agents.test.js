// The agents' protocol, paths between WSL and Windows, and comments that
// follow their lines.
const assert = require('assert');
const { protocol } = require('../src/agents/protocol.js');
const { toPaperview, toAgent } = require('../src/agents/paths.js');
const { TOOLS } = require('../src/agents/tools.js');
const { anchorOf, placeOf, findWords, turned } = require('../src/renderer/comment-place.js');

// Node ends without an error when what it waits for never comes.
process.exitCode = 1;
(async () => {
  const sent = [], calls = [];
  const take = protocol({
    info: { name: 'paperview', version: '1' }, instructions: 'Hi', tools: TOOLS, send: (m) => sent.push(m),
    call: async (name, args, { client, signal, progress }) => {
      calls.push([name, args, client?.name]);
      if (args.path === 'wait') { progress('Waiting'); await new Promise((_r, no) => signal.addEventListener('abort', () => no(new Error('stopped')))); }
      if (args.path === 'bad') throw new Error('No such file');
      return 'done';
    },
  });
  let id = 0;
  const ask = async (method, params) => { const mine = ++id; await take(JSON.stringify({ jsonrpc: '2.0', id: mine, method, params })); return sent.find((m) => m.id === mine); };

  const _meta = { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientInfo': { name: 'claude-code' }, 'io.modelcontextprotocol/clientCapabilities': {} };
  const found = (await ask('server/discover', { _meta })).result;
  assert.deepStrictEqual([found.resultType, found.supportedVersions, found.instructions, found._meta['io.modelcontextprotocol/serverInfo'].name], ['complete', ['2026-07-28'], 'Hi', 'paperview']);
  const listed = (await ask('tools/list', { _meta })).result;
  assert.deepStrictEqual([listed.resultType, listed.cacheScope, ...listed.tools.map((t) => t.name)], ['complete', 'public', 'show_file', 'whats_open', 'comment', 'request_review', 'wait_for_review']);
  const done = (await ask('tools/call', { name: 'show_file', arguments: { path: 'a' }, _meta })).result;
  assert.deepStrictEqual([done.content, done.isError], [[{ type: 'text', text: 'done' }], false]);
  assert.deepStrictEqual(calls, [['show_file', { path: 'a' }, 'claude-code']]);
  assert.strictEqual((await ask('tools/call', { name: 'show_file', arguments: { path: 'bad' }, _meta })).result.isError, true);
  assert.strictEqual((await ask('tools/call', { name: 'delete_file', _meta })).error.code, -32602);
  assert.strictEqual((await ask('nothing/here', { _meta })).error.code, -32601);
  await take('{');
  assert.strictEqual(sent.at(-1).error.code, -32700);
  // Cancelled, a call that waits ends, after it said it was waiting.
  const waits = ask('tools/call', { name: 'show_file', arguments: { path: 'wait' }, _meta: { ..._meta, progressToken: 'p' } });
  await new Promise((r) => setTimeout(r, 5));
  assert.deepStrictEqual(sent.at(-1).params, { progressToken: 'p', progress: 1, message: 'Waiting' });
  await take(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: 7 } }));
  assert.strictEqual((await waits).result.isError, true);
  // Another version, and the handshake of the older ones, are told which one it speaks.
  for (const [method, params] of [['tools/list', { _meta: { ..._meta, 'io.modelcontextprotocol/protocolVersion': '2030-01-01' } }], ['initialize', { protocolVersion: '2025-11-25', clientInfo: { name: 'old' } }], ['tools/list', {}]]) {
    const { error } = await ask(method, params);
    assert.deepStrictEqual([error.code, error.data.supported], [-32022, ['2026-07-28']], method);
    assert.match(error.message, /speaks MCP 2026-07-28, and got/);
  }

  const wsl = { distro: 'Ubuntu', cwd: '/home/ada/app' };
  for (const [agent, here] of [['/home/ada/app/a b.js', '\\\\wsl.localhost\\Ubuntu\\home\\ada\\app\\a b.js'], ['/mnt/c/Users/ada/x.pdf', 'C:\\Users\\ada\\x.pdf']]) {
    assert.strictEqual(toPaperview(agent, wsl), here);
    assert.strictEqual(toAgent(here, wsl), agent);
  }
  assert.strictEqual(toPaperview('../src/a.js', wsl), '\\\\wsl.localhost\\Ubuntu\\home\\ada\\src\\a.js');
  assert.strictEqual(toPaperview('C:/x/y.txt', wsl), 'C:\\x\\y.txt');
  assert.strictEqual(toPaperview('b.txt', { cwd: 'D:\\work' }), 'D:\\work\\b.txt');
  assert.strictEqual(toAgent('\\\\wsl$\\Ubuntu\\etc\\hosts', wsl), '/etc/hosts');
  assert.strictEqual(toPaperview('c:\\work\\a.md', { cwd: 'D:\\' }), 'C:\\work\\a.md', 'a drive is written one way');
  // Windows has other letters for those it can't have in a name.
  assert.strictEqual(toPaperview('at 10:30.md', wsl), '\\\\wsl.localhost\\Ubuntu\\home\\ada\\app\\at 10\uf03a30.md');
  assert.strictEqual(toAgent('\\\\wsl.localhost\\Ubuntu\\at 10\uf03a30.md', wsl), '/at 10:30.md');
  assert.throws(() => toPaperview('', wsl));

  const file = ['a', 'b {', '  same', '}', 'c {', '  same', '}', 'd'];
  const at = anchorOf(file, 6);
  assert.deepStrictEqual(placeOf(file, at), { line: 6, endLine: 6 });
  assert.deepStrictEqual(placeOf(['new', 'new', ...file], at), { line: 8, endLine: 8 }, 'it moves along, to the one of two with the same lines around it');
  assert.deepStrictEqual(placeOf(file.map((l) => '    ' + l), at), { line: 6, endLine: 6 }, 'indented, it is the same line');
  assert.strictEqual(placeOf(file.filter((l) => !l.includes('same')), at), null, 'gone');
  assert.deepStrictEqual(placeOf(['x', ...file], anchorOf(file, 2, 4)), { line: 3, endLine: 5 });
  assert.deepStrictEqual(anchorOf(file, 99, 100).line, 8, 'past the end, it is the last line');

  const text = 'The rent is \u201c1,200\u201d a month. The deposit is one\nmonth\u2019s rent, paid in ad-\nvance. The rent is due on the 1st.';
  const words = (w, near) => { const at = findWords(text, w, near); return at && text.slice(...at); };
  assert.strictEqual(words({ words: 'rent is "1,200" a  month' }), 'rent is \u201c1,200\u201d a month', 'other quote marks and spaces');
  assert.strictEqual(words({ words: "one month's rent, paid in advance" }), 'one\nmonth\u2019s rent, paid in ad-\nvance', 'over a line end, and a word split at one');
  assert.strictEqual(words({ words: '**deposit** is `one`' }), 'deposit is one', 'marked up');
  assert.deepStrictEqual(findWords(text, { words: 'The rent is' })[0], 0, 'the first of two');
  assert(findWords(text, { words: 'The rent is' }, [50, 999])[0] > 60, 'the one on the page meant');
  assert.strictEqual(words({ words: 'The deposit', until: 'in advance.' }), 'The deposit is one\nmonth\u2019s rent, paid in ad-\nvance.', 'from some words to later ones');
  assert.strictEqual(words({ words: 'The deposit', until: '1,200' }), null, 'not to earlier ones');
  assert.strictEqual(words({ words: 'the landlord' }), null);
  assert.strictEqual(words({ words: ' - ' }), null);
  for (const [whole, part] of [['\u2705 ok \u{1f680} start \u{1f4e6} Total due 42.', 'Total due'], ['\u{20bb7}\u91ce\u5bb6 at noon', 'noon'], ['to the \u{1f680}', 'the \u{1f680}']]) assert.strictEqual(whole.slice(...findWords(whole, { words: part })), part, 'an emoji moves nothing');
  assert.deepStrictEqual([0, 90, 180, 270].map((d) => Object.values(turned({ x: 5, y: 10, w: 20, h: 30 }, d))), [[5, 10, 20, 30], [60, 5, 30, 20], [75, 60, 20, 30], [10, 75, 30, 20]], 'a box turns with its page');
  process.exitCode = 0;
  console.log('ok: agents are understood, paths lead to the same file, and comments follow their lines');
})();
