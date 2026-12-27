// Connects the agents on this PC to Paperview, on Windows and in each WSL distribution: Claude Code
// by a plugin, Pi by an extension, and Codex by a part of its config.toml. Each starts mcp.js for
// the tools, and turn.js right before and after the agent edits a file itself.
// test/connect.test.js checks it.
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const { system, runInWsl, wslDistros } = require('../wsl.js');

const isDir = (p) => fs.stat(p).then((st) => st.isDirectory(), () => false);
const textOf = (p) => fs.readFile(p, 'utf8').catch((e) => { if (e.code === 'ENOENT') return ''; throw e; });
// Written in place, which keeps who may read a file, and the link it may be.
async function put(file, text) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, text);
}
const json = (value) => JSON.stringify(value, null, 2) + '\n';

// ---------- where they are ----------

// Where each keeps its things: a variable of its own can say so, and it's under the home folder otherwise.
// proof: a folder in there that only the agent itself makes.
const HOMES = {
  claude: { variable: 'CLAUDE_CONFIG_DIR', usual: '.claude', proof: 'projects' },
  codex: { variable: 'CODEX_HOME', usual: '.codex', proof: '' },
  pi: { variable: 'PI_CODING_AGENT_DIR', usual: '.pi/agent', proof: '' },
};
const LOOK = Object.entries(HOMES).map(([agent, { variable, usual, proof }]) => `d=\${${variable}:-$HOME/${usual}}; [ -d "$d/${proof}" ] && echo "found ${agent} $(readlink -f "$d")"`).join('\n') + '\ntrue';

// [{ agent, distro, dir }], without a distro on Windows. before: where they were, which goes for a distribution that
// doesn't answer.
async function agentsHere(before) {
  if (process.env.PAPERVIEW_AGENTS) return JSON.parse(process.env.PAPERVIEW_AGENTS);
  const here = Object.entries(HOMES).map(async ([agent, { variable, usual, proof }]) => {
    const dir = process.env[variable] || path.join(os.homedir(), usual);
    return await isDir(path.join(dir, proof)) ? [{ agent, dir }] : [];
  });
  const inside = (await wslDistros()).map(async ({ name: distro }) => {
    const out = await runInWsl({ distro, path: '/' }, 'sh', ['-lc', LOOK]).catch(() => null);
    if (!out) return before.filter((place) => place.distro === distro);
    return [...out.toString().matchAll(/^found (\w+) (\/.*)$/gm)].map(([, agent, dir]) => ({ agent, distro, dir: `\\\\wsl.localhost\\${distro}${dir.replaceAll('/', '\\')}` }));
  });
  return (await Promise.all([...here, ...inside])).flat();
}

// ---------- how they start Paperview's side ----------

const quoted = (s) => `'${s.replaceAll("'", "'\\''")}'`;
const partOf = (app, name) => path.join(app.resources, 'app.asar', 'src', 'agents', name);
// In WSL, everything goes through the paperview command. Without a Paperview there, it does nothing.
// Another agent started by Claude Code has its variables too, but works in a folder of its own.
const inWslShell = ({ agent }, app, args) => ({
  command: 'sh',
  args: ['-c', `${agent === 'claude' ? '' : 'unset CLAUDE_PROJECT_DIR; '}p=$(wslpath ${quoted(path.join(app.resources, 'wsl', 'paperview'))}) && [ -f "$p" ] || exit 0; exec sh "$p" "$@"`, 'sh', ...args],
});
const server = (place, app) => (place.distro ? inWslShell(place, app, ['mcp']) : { command: app.exe, args: [partOf(app, 'mcp.js')], env: { ELECTRON_RUN_AS_NODE: '1' } });
// On Windows, for hooks, which can't set a variable: a script that does.
function turnScript(app) {
  const inScript = (p) => `"${p.replaceAll('%', '%%')}"`;
  return ['@chcp 65001 >nul', `@if not exist ${inScript(app.exe)} exit /b 0`, '@set ELECTRON_RUN_AS_NODE=1', `@${inScript(app.exe)} ${inScript(partOf(app, 'turn.js'))} %*`, ''].join('\r\n');
}

// ---------- each of them ----------

// Each connects in a place, says no with false if something of the same name is there that isn't
// Paperview's, and takes away what it put.
const AGENTS = {
  // A plugin in its folder of skills, which it loads by itself.
  claude: {
    at: (dir) => path.join(dir, 'skills', 'paperview'),
    isOurs: (at) => textOf(path.join(at, '.claude-plugin', 'plugin.json')).then((t) => JSON.parse(t).repository?.endsWith('/Taanviir/paperview') === true).catch(() => false),
    async connect(place, app) {
      const at = this.at(place.dir);
      if (await isDir(at) && !(await this.isOurs(at))) return false;
      // It waits a tenth of a second for the first one, which copies the file.
      const hook = (when) => [{ matcher: 'Edit|MultiEdit|Write|NotebookEdit', hooks: [{ type: 'command', timeout: 10, ...(when === 'after' && { async: true }), ...(place.distro ? inWslShell(place, app, ['turn', when, 'claude-code']) : { command: system('cmd.exe'), args: ['/d', '/c', '${CLAUDE_PLUGIN_ROOT}\\turn.cmd', when, 'claude-code'] }) }] }];
      await put(path.join(at, '.claude-plugin', 'plugin.json'), json({ name: 'paperview', version: app.version, description: 'Shows files in Paperview, and what changed in them. Switch it off in the Settings of Paperview.', author: { name: 'Taanviir' }, repository: 'https://github.com/Taanviir/paperview' }));
      await put(path.join(at, '.mcp.json'), json({ mcpServers: { paperview: server(place, app) } }));
      await put(path.join(at, 'hooks', 'hooks.json'), json({ hooks: { PreToolUse: hook('before'), PostToolUse: hook('after') } }));
      if (!place.distro) await put(path.join(at, 'turn.cmd'), turnScript(app));
      return true;
    },
    async disconnect({ dir }) {
      if (await this.isOurs(this.at(dir))) await fs.rm(this.at(dir), { recursive: true, force: true });
    },
  },

  // A part at the end of its settings, between two lines that say it's Paperview's. It asks the user to
  // trust the hooks in it, once, as long as they stay the same.
  codex: {
    OURS: /\n*# Paperview, switched on in its Settings\n[^]*?\n# End of Paperview\n/,
    // The settings without that part. Tables another program put into it since stay.
    without(text) {
      return text.replace(this.OURS, (part) => {
        // A hook is two tables, the second with its command.
        const tables = part.replace('# End of Paperview\n', '').split(/^(?=\[(?!\[hooks\.\w+\.hooks\]\]))/m).slice(1);
        const isOurs = (t) => /^\[mcp_servers\.paperview[.\]]/.test(t) || (/^\[\[hooks\./.test(t) && /[\\/]paperview['"]|paperview-turn\.cmd/.test(t));
        return '\n' + tables.filter((t) => !isOurs(t)).map((t) => '\n' + t.trimEnd() + '\n').join('');
      });
    },
    async connect(place, app) {
      const file = path.join(place.dir, 'config.toml'), rest = this.without(await textOf(file));
      if (/^\s*\[\s*mcp_servers\s*\.\s*["']?paperview["']?\s*\]/m.test(rest)) return false;
      const script = path.join(place.dir, 'paperview-turn.cmd');
      if (!place.distro) await put(script, turnScript(app));
      const hook = (when) => {
        const { command, args } = inWslShell(place, app, ['turn', when, 'codex']);
        return place.distro ? [command, ...args.map(quoted)].join(' ') : `${system('cmd.exe')} /d /c "${script}" ${when} codex`;  // run by PowerShell
      };
      const { command, args, env } = server(place, app), says = JSON.stringify;  // strings are written the same in both
      const lines = ['# Paperview, switched on in its Settings', '[mcp_servers.paperview]', `command = ${says(command)}`, `args = [${args.map(says).join(', ')}]`,
        env ? 'env = { ELECTRON_RUN_AS_NODE = "1" }' : 'env_vars = ["WSL_DISTRO_NAME", "WSL_INTEROP"]', ''];
      for (const [event, when] of [['PreToolUse', 'before'], ['PostToolUse', 'after']]) lines.push(`[[hooks.${event}]]`, 'matcher = "^apply_patch$"', `[[hooks.${event}.hooks]]`, 'type = "command"', `command = ${says(hook(when))}`, 'timeout = 10', ...(when === 'after' ? ['async = true'] : []), '');
      await put(file, `${rest.trimEnd()}\n\n${lines.join('\n').trimEnd()}\n# End of Paperview\n`.trimStart());
      return true;
    },
    async disconnect({ dir }) {
      const file = path.join(dir, 'config.toml'), text = await textOf(file), rest = this.without(text);
      if (rest !== text) await put(file, rest.trimStart());
      await fs.rm(path.join(dir, 'paperview-turn.cmd'), { force: true });
    },
  },

  // An extension, which it loads by itself.
  pi: {
    FIRST: '// Shows files in Paperview, and what changed in them. Switch it off in the Settings of Paperview.\n',
    at: (dir) => path.join(dir, 'extensions', 'paperview.js'),
    async connect(place, app) {
      const at = this.at(place.dir), there = await textOf(at);
      if (there && !there.startsWith(this.FIRST)) return false;
      const turn = place.distro ? inWslShell(place, app, ['turn']) : { ...server(place, app), args: [partOf(app, 'turn.js')] };
      await put(at, `${this.FIRST}import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

const server = ${JSON.stringify({ ...server(place, app), protocol: '2026-07-28', exposure: 'direct' }, null, 2)};
const turn = ${JSON.stringify(turn, null, 2)};

export default function (pi) {
  if (/[\\\\/]/.test(server.command) && !existsSync(server.command)) return;  // Paperview was uninstalled
  pi.registerMcpServer('paperview', server);
  const tell = (when, { toolName, input }, ctx) => !['edit', 'write'].includes(toolName) ? undefined : new Promise((done) => {
    const child = spawn(turn.command, [...turn.args, when, 'pi'], { cwd: ctx.cwd, env: { ...process.env, ...turn.env }, stdio: ['pipe', 'ignore', 'ignore'], windowsHide: true });
    child.on('error', done).on('exit', done);
    child.stdin.on('error', done).end(JSON.stringify({ tool_input: input, cwd: ctx.cwd }));
  });
  pi.on('tool_call', async (event, ctx) => { await tell('before', event, ctx); });
  pi.on('tool_result', (event, ctx) => { tell('after', event, ctx); });
}
`);
      return true;
    },
    async disconnect({ dir }) {
      if ((await textOf(this.at(dir))).startsWith(this.FIRST)) await fs.rm(this.at(dir));
    },
  },
};

// Returns where they're connected now. before: where they were. One that fails there stays listed, so that it can be
// disconnected.
async function connectAgents(app, before = []) {
  const done = await Promise.all((await agentsHere(before)).map((place) => AGENTS[place.agent].connect(place, app).then((yes) => yes && place).catch((e) => {
    console.warn(`Connecting ${place.agent}:`, e.message);
    return before.some((b) => b.agent === place.agent && b.dir === place.dir) && place;
  })));
  return done.filter(Boolean);
}
const disconnectAgents = (places) => Promise.all(places.map((place) => AGENTS[place.agent].disconnect(place).catch((e) => console.warn(`Disconnecting ${place.agent}:`, e.message))));

module.exports = { connectAgents, disconnectAgents };
