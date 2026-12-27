// Agents are connected without touching what's the user's, and disconnected without a trace.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { connectAgents, disconnectAgents } = require('../src/agents/connect.js');

(async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'paperview-connect-'));
  const at = (...p) => path.join(base, ...p), read = (...p) => fs.readFileSync(at(...p), 'utf8');
  const put = (text, ...p) => { fs.mkdirSync(path.dirname(at(...p)), { recursive: true }); fs.writeFileSync(at(...p), text); };
  const app = { exe: '/It\'s 100%/Paperview.exe', resources: '/It\'s 100%/resources', version: '1.0.0' };
  const connect = (places) => { process.env.PAPERVIEW_AGENTS = JSON.stringify(places); return connectAgents(app); };
  try {
    const places = ['claude', 'codex', 'pi'].flatMap((agent) => [{ agent, dir: at('win', agent) }, { agent, distro: 'Ubuntu', dir: at('wsl', agent) }]);
    const mine = '# Mine\nmodel = "x"\n\n[tui]\ntheme = "dark"\n';
    put(mine, 'wsl', 'codex', 'config.toml');
    // An older version's hooks.
    put('{"repository": "https://github.com/Taanviir/paperview"}', 'win', 'claude', 'skills', 'paperview', '.claude-plugin', 'plugin.json');
    put('{}', 'win', 'claude', 'skills', 'paperview', 'hooks', 'hooks.json');
    put('', 'win', 'codex', 'paperview-turn.cmd');
    assert.deepStrictEqual(await connect(places), places);
    for (const old of ['win/claude/skills/paperview/hooks/hooks.json', 'win/codex/paperview-turn.cmd']) assert(!fs.existsSync(at(old)), 'what an older version put there goes');
    const files = ['win/claude/skills/paperview/.mcp.json', 'wsl/claude/skills/paperview/.mcp.json', 'win/pi/extensions/paperview.js', 'wsl/pi/extensions/paperview.js'];
    for (const file of files) assert(fs.existsSync(at(file)), file);
    for (const file of files.filter((f) => f.includes('/pi/'))) assert.strictEqual(typeof (await import('data:text/javascript,' + encodeURIComponent(read(file)))).default, 'function', file);

    // Twice is as good as once, and what Codex writes after it stays.
    const once = read('wsl/codex/config.toml');
    assert(once.startsWith(mine) && once.includes('[mcp_servers.paperview]'));
    assert.deepStrictEqual(await connect(places), places);
    assert.strictEqual(read('wsl/codex/config.toml'), once);
    fs.appendFileSync(at('wsl/codex/config.toml'), '\n[hooks.state]\n');
    // Also what it puts between Paperview's lines.
    put(read('wsl/codex/config.toml').replace('# End of Paperview\n', '\n[projects."/x"]\ntrust_level = "trusted"\n\n[[hooks.Stop]]\n[[hooks.Stop.hooks]]\ntype = "command"\ncommand = "mine"\n# End of Paperview\n'), 'wsl', 'codex', 'config.toml');
    await disconnectAgents(places);
    assert.strictEqual(read('wsl/codex/config.toml').replace(/\n+/g, '\n'), (mine + '[projects."/x"]\ntrust_level = "trusted"\n[[hooks.Stop]]\n[[hooks.Stop.hooks]]\ntype = "command"\ncommand = "mine"\n[hooks.state]\n').replace(/\n+/g, '\n'));
    assert.strictEqual(read('win/codex/config.toml'), '');
    for (const file of ['win/claude/skills/paperview', 'wsl/claude/skills/paperview', ...files]) assert(!fs.existsSync(at(file)), file);

    // Something of the user's own by that name stays theirs.
    const own = { claude: ['skills/paperview/SKILL.md', 'mine'], codex: ['config.toml', '[mcp_servers.paperview]\ncommand = "mine"\n'], pi: ['extensions/paperview.js', 'mine'] };
    const theirs = Object.keys(own).map((agent) => ({ agent, dir: at('own', agent) }));
    for (const [agent, [name, text]] of Object.entries(own)) put(text, 'own', agent, name);
    assert.deepStrictEqual(await connect(theirs), []);
    await disconnectAgents(theirs);
    for (const [agent, [name, text]] of Object.entries(own)) assert.strictEqual(read('own', agent, name), text);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
  console.log('ok - agents are connected and disconnected, and what is the user\'s stays');
})();
