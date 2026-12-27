// Tries the update people will get, before it's published: pnpm test:update
//
// It takes the last release as it was published and the build in dist/, gives both another
// name (Paperview Trial), installs the old one, and has it find, download and install the new
// one from a server here. Then it removes the trial again. An installed Paperview is left alone.
// Everything is started through Explorer, as if clicked: what a Store app such as Claude's
// starts sees a registry of its own.
import assert from 'node:assert';
import fs from 'node:fs';
import http from 'node:http';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { execFile, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { promisify } from 'node:util';

const require = createRequire(import.meta.url);
const asar = require('@electron/asar');
const root = path.join(import.meta.dirname, '..', '..');
process.chdir(root);
const NAME = 'Paperview Trial', ID = 'paperview-trial', PORT = 48731, DEBUG = 48732;
const REPO = 'https://github.com/Taanviir/paperview/releases/download';
const next = require('../../package.json').version;
const last = process.argv[2] || execFileSync('git', ['tag', '--sort=-v:refname']).toString().split('\n').map((t) => t.slice(1)).find((v) => v && v !== next);

const run = (...args) => execFileSync(args[0], args.slice(1), { cwd: '/mnt/c', stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
const win = (p) => run('wslpath', '-w', p);
const folder = (name) => run('wslpath', run('cmd.exe', '/c', `echo %${name}%`));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, seconds, check) => {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await wait(400)) {
    const value = await check();
    if (value) return value;
  }
  throw new Error('waited for ' + what);
};
const step = (text) => console.log(`${new Date().toTimeString().slice(0, 8)} ${text}`);

const [local, roaming, temp] = ['LOCALAPPDATA', 'APPDATA', 'TEMP'].map(folder);
const home = path.join(local, 'Programs', ID);
const exe = path.join(home, NAME + '.exe');
const base = path.join(temp, 'paperview-update-test');
const cache = path.join(root, 'node_modules', '.cache', 'update-test');
fs.mkdirSync(cache, { recursive: true });
const stage = fs.mkdtempSync(path.join(cache, 'stage-'));

// ---------- the two copies ----------

// An installer of a built app under the trial's name. files: the app's folder. scripts: the
// folder with that version's build/installer-nsh.js.
async function installerOf(version, files, scripts) {
  const dir = path.join(stage, version), app = path.join(dir, 'app'), out = path.join(dir, 'out');
  fs.cpSync(files, app, { recursive: true });
  fs.renameSync(path.join(app, 'Paperview.exe'), path.join(app, NAME + '.exe'));
  const packed = path.join(app, 'resources', 'app.asar'), open = path.join(dir, 'open');
  asar.extractAll(packed, open);
  const about = JSON.parse(fs.readFileSync(path.join(open, 'package.json'), 'utf8'));
  assert.equal(about.version, version);
  fs.writeFileSync(path.join(open, 'package.json'), JSON.stringify({ ...about, name: ID, productName: NAME }));
  fs.rmSync(packed + '.unpacked', { recursive: true, force: true });
  await asar.createPackageWithOptions(open, packed, { unpack: '**/onnxruntime-web/**/*.wasm' });
  fs.rmSync(open, { recursive: true });
  // GitHub's downloads can be asked for one part at a time.
  const feed = { provider: 'generic', url: `http://127.0.0.1:${PORT}`, useMultipleRangeRequest: false };
  fs.writeFileSync(path.join(app, 'resources', 'app-update.yml'), Object.entries({ ...feed, updaterCacheDirName: ID + '-updater' }).map(([k, v]) => `${k}: ${v}`).join('\n') + '\n');

  const include = path.join(dir, 'installer.nsh');
  execFileSync('node', [path.join(scripts, 'build', 'installer-nsh.js'), NAME, include, ID]);
  const { nsis } = require('../../package.json').build;
  const config = path.join(dir, 'config.json');
  fs.writeFileSync(config, JSON.stringify({
    appId: 'local.' + ID, productName: NAME, extraMetadata: { name: ID, version },
    directories: { output: out, buildResources: path.join(root, 'build') },
    win: { icon: path.join(root, 'build', 'icon.ico'), signAndEditExecutable: false, target: ['nsis'] },
    nsis: { ...nsis, artifactName: 'Trial-Setup.exe', shortcutName: NAME, uninstallDisplayName: NAME, include },
    publish: [feed],
  }));
  await promisify(execFile)('node_modules/.bin/electron-builder', ['--win', 'nsis', '--prepackaged', app, '--config', config, '--publish', 'never'],
    { env: { ...process.env, PATH: path.join(root, 'build', 'bin') + ':' + process.env.PATH }, maxBuffer: 1e8 });
  return { app, out };
}

// An installer is kept for as long as what makes it stays the same.
const how = createHash('sha256').update(fs.readFileSync(import.meta.filename)).update(JSON.stringify(require('../../package.json').build.nsis))
  .update(require('electron-builder/package.json').version).digest('hex').slice(0, 12);
async function lastRelease() {
  const kept = path.join(cache, `${last}-${how}`);
  for (const name of fs.readdirSync(cache)) if (/^[\d.]+(-\w+|\.zip)$/.test(name) && ![last + '.zip', path.basename(kept)].includes(name)) fs.rmSync(path.join(cache, name), { recursive: true });
  if (!fs.existsSync(kept)) fs.renameSync((await makeLast()).out, kept);
  return { out: kept };
}
async function makeLast() {
  const zip = path.join(cache, last + '.zip');
  if (!fs.existsSync(zip)) {
    const r = await fetch(`${REPO}/v${last}/Paperview-portable.zip`);
    assert(r.ok, `${last} could not be downloaded`);
    fs.writeFileSync(zip + '.part', Buffer.from(await r.arrayBuffer()));
    fs.renameSync(zip + '.part', zip);
  }
  const at = path.join(stage, 'last');
  execFileSync('python3', ['-I', '-m', 'zipfile', '-e', zip, at]);
  const scripts = path.join(stage, 'scripts');
  fs.mkdirSync(scripts);
  execFileSync('sh', ['-c', 'git archive "v$1" build src/renderer/file-types.js | tar -x -C "$2"', '-', last, scripts]);
  return installerOf(last, path.join(at, 'Paperview'), scripts);
}

// Hands out both installers as GitHub would: each version in a folder of its own.
const sent = { full: 0, parts: 0 };
function serve(old, fresh) {
  const latest = fs.readFileSync(path.join(fresh.out, 'latest.yml'), 'utf8').replaceAll('Trial-Setup.exe', `${next}/Trial-Setup.exe`);
  return http.createServer((req, res) => {
    const name = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (name === '/latest.yml') return res.end(latest);
    const m = /^\/([\d.]+)\/(Trial-Setup\.exe(?:\.blockmap)?)$/.exec(name);
    const file = m && path.join((m[1] === next ? fresh : old).out, m[2]);
    if (!file || !fs.existsSync(file)) return res.writeHead(404).end();
    const { size } = fs.statSync(file);
    const range = /^bytes=(\d+)-(\d+)$/.exec(req.headers.range || '');
    const [start, end] = range ? [Number(range[1]), Number(range[2])] : [0, size - 1];
    if (file.endsWith('.exe') && req.method === 'GET') sent[range ? 'parts' : 'full'] += end - start + 1;
    res.writeHead(range ? 206 : 200, { 'content-length': end - start + 1, 'accept-ranges': 'bytes', ...(range && { 'content-range': `bytes ${start}-${end}/${size}` }) });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file, { start, end }).pipe(res);
  }).listen(PORT, '127.0.0.1');
}

// ---------- Windows ----------

// Runs a command line through Explorer, without a window of its own, and returns what it prints.
let count = 0;
async function outside(command, { finish = true, seconds = 120 } = {}) {
  const n = ++count, script = path.join(base, `run ${n}.vbs`), out = path.join(base, `out ${n}.txt`), done = path.join(base, `done ${n}.txt`);
  const line = finish ? `cmd /c "${command} > "${win(base)}\\out ${n}.txt" 2>&1 & echo done > "${win(base)}\\done ${n}.txt""` : command;
  fs.writeFileSync(script, `CreateObject("WScript.Shell").Run "${line.replaceAll('"', '""')}", ${finish ? 0 : 1}, False\r\n`);
  try { run('explorer.exe', win(script)); } catch { /* Explorer always says 1 */ }
  if (!finish) return '';
  await until(command, seconds, () => fs.existsSync(done));
  return fs.readFileSync(out, 'latin1');
}
const running = () => run('tasklist.exe', '/FI', `IMAGENAME eq ${NAME}.exe`, '/FO', 'CSV', '/NH').includes(NAME);
const title = () => run('powershell.exe', '-NoProfile', '-WindowStyle', 'Hidden', '-Command', `Get-Process '${NAME}' -EA 0 | ? MainWindowTitle | % MainWindowTitle; exit 0`);

async function ask(steps) {
  const file = path.join(base, 'ask.json'), out = path.join(base, 'answer.json');
  fs.rmSync(out, { force: true });
  fs.writeFileSync(file, JSON.stringify({ port: DEBUG, steps, out: win(out) }));
  fs.copyFileSync(path.join(import.meta.dirname, 'drive.js'), path.join(base, 'drive.js'));
  // The trial's own exe, as Node.
  execFile(exe, [win(path.join(base, 'drive.js')), win(file)], { cwd: base, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', WSLENV: (process.env.WSLENV ? process.env.WSLENV + ':' : '') + 'ELECTRON_RUN_AS_NODE' } }, () => {});
  await until('its answers', steps.reduce((n, [, s]) => n + s, 90), () => fs.existsSync(out));
  await wait(200);
  const { answers, error } = JSON.parse(fs.readFileSync(out, 'utf8'));
  if (error) throw new Error(error);
  return answers.map((a) => a.value);
}
async function close() {
  try { run('taskkill.exe', '/IM', NAME + '.exe'); } catch { /* not running */ }
  await until('the trial to close', 30, () => !running());
}
async function remove() {
  if (running()) await close();
  const uninstaller = path.join(home, `Uninstall ${NAME}.exe`);
  if (fs.existsSync(uninstaller)) {
    await outside(`"${win(uninstaller)}" /currentuser /S`);
    await until('the trial to be removed', 90, () => !fs.existsSync(home));
  }
  for (const p of [path.join(roaming, NAME), path.join(local, ID + '-updater')]) fs.rmSync(p, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
}

// ---------- the update ----------

const list = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.relative(dir, path.join(e.parentPath, e.name))).sort();
let server;
let failed;
try {
  fs.rmSync(base, { recursive: true, force: true });
  fs.mkdirSync(path.join(base, 'docs', 'more'), { recursive: true });
  fs.writeFileSync(path.join(base, 'docs', 'notes.txt'), 'First line\r\n');
  fs.writeFileSync(path.join(base, 'docs', 'more', 'other.txt'), 'Other\r\n');
  assert.equal(require('js-yaml').load(fs.readFileSync('dist/latest.yml', 'utf8')).version, next, 'dist/ holds this version: run pnpm build:win first');

  step(`making installers of ${last}, as published, and ${next}`);
  const [old, fresh] = await Promise.all([lastRelease(), installerOf(next, path.join(root, 'dist', 'win-unpacked'), root)]);
  server = serve(old, fresh);

  step(`installing ${last}`);
  await remove();
  fs.rmSync(home, { recursive: true, force: true });  // from a run that was cut short
  fs.copyFileSync(path.join(old.out, 'Trial-Setup.exe'), path.join(base, 'old-setup.exe'));
  await outside(`"${win(base)}\\old-setup.exe" /S`, { seconds: 240 });
  await until(`${last} to be there`, 60, () => fs.existsSync(exe));
  if (running()) await close();

  step('using it, and having it look for the new version');
  const start = (args = '') => outside(`"${win(exe)}" --remote-debugging-port=${DEBUG} ${args}`.trim(), { finish: false });
  await start(`"${win(path.join(base, 'docs'))}"`);
  const notes = JSON.stringify(win(path.join(base, 'docs', 'notes.txt')));
  const [version] = await ask([
    ['about.then((a) => a.version)', 30],
    ["state.root && state.files.length === 2 && (localStorage.setItem('askedUpdates', 'yes'), true)", 30],
    [`openPath(${notes}).then(() => state.path === ${notes})`, 10],
    ["window.api.setTheme('dark').then(() => setPins([state.root])).then(() => true)", 10],
    ['window.api.checkUpdate().then(() => true)', 10],  // rather than wait for it to look by itself
    ["update.state === 'ready'", 240],
    ['(setTimeout(restart, 300), true)', 5],
  ]);
  assert.equal(version, last);

  assert(sent.parts > 0 && sent.full === 0, 'only what changed is fetched');
  step(`updating (${Math.round(sent.parts / 1e6)} MB fetched in parts, ${Math.round(sent.full / 1e6)} MB whole)`);
  const packed = path.join(home, 'resources', 'app.asar');
  const wanted = fs.readFileSync(path.join(fresh.app, 'resources', 'app.asar'));
  await until(`${next} to be installed`, 240, () => fs.existsSync(packed) && fs.statSync(packed).size === wanted.length && fs.readFileSync(packed).equals(wanted));
  // The window is there a moment before its file is.
  const seen = [];
  await until('it to open again with the same file', 120, () => { const t = title(); if (t !== seen.at(-1)) seen.push(t); return t.startsWith('notes.txt - '); })
    .catch((e) => { throw new Error(`${e.message}; its titles were ${JSON.stringify(seen)}`); });
  step(`it opened again as ${JSON.stringify(seen)}`);
  // Without a message, as only then the names that differ are printed.
  assert.deepStrictEqual(list(home), [...list(fresh.app), `Uninstall ${NAME}.exe`].sort());

  step('looking at what came along');
  await close();
  await start();
  const [now, kept, state] = await ask([
    ['about.then((a) => a.version)', 30],
    ["state.path && window.api.getTheme().then((theme) => JSON.stringify({ theme, pins: pins.list.length, file: baseName(state.path), files: state.files.length }))", 30],
    ["['current', 'failed'].includes(update.state) ? update.state : void window.api.checkUpdate()", 60],
  ]);
  assert.equal(now, next);
  assert.deepEqual(JSON.parse(kept), { theme: 'dark', pins: 1, file: 'notes.txt', files: 2 });
  assert.equal(state, 'current', 'it knows it is up to date');
  const log = path.join(roaming, NAME, 'logs', 'problems.log');
  assert(!fs.existsSync(log), fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '');

  step('removing it');
  // Where the installer writes. Windows keeps notes of its own on any program, which stay.
  const traces = async () => (await outside(`reg query HKCU\\Software /s /f "${NAME}"`)).split(/^(?=HKEY_)/m)
    .filter((key) => /^HKEY_CURRENT_USER\\Software\\(Classes\\(?!Local Settings)|RegisteredApplications|Paperview Trial|Microsoft\\Windows\\CurrentVersion\\Uninstall)/.test(key));
  assert.notDeepEqual(await traces(), [], 'the registry has it');
  await remove();
  assert.deepEqual(await traces(), [], 'nothing is left in the registry');
  // The next release's test starts from this one: build/release.mjs keeps it once it's published.
  const tested = path.join(cache, 'tested');
  fs.rmSync(tested, { recursive: true, force: true });
  fs.mkdirSync(tested);
  fs.renameSync(fresh.out, path.join(tested, `${next}-${how}`));
  console.log(`ok - ${last} updates itself to ${next}, keeps its settings, and can be removed`);
} catch (e) {
  failed = e;
  console.error(`not ok - ${e.stack}`);
  await wait(15000);  // it may be in the middle of starting again
  await remove().catch((x) => console.error('The trial could not be removed: ' + x.message));
} finally {
  server?.close();
  server?.closeAllConnections();
  fs.rmSync(stage, { recursive: true, force: true });
  if (!failed) fs.rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
}
process.exit(failed ? 1 : 0);
