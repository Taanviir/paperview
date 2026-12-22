// Runs the interface tests (cases.js) in the real app: pnpm test:ui
//
// From WSL it runs the packed app that build:win just made, dist/win-unpacked, under a copy
// of its own Electron kept in Windows' temp folder. On Windows it runs the source. Either
// way it has settings and files of its own, so an installed Paperview is left alone.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { makeFixtures } from './fixtures.mjs';

const require = createRequire(import.meta.url);
const here = import.meta.dirname;
const root = path.join(here, '..', '..');
const wsl = Boolean(process.env.WSL_DISTRO_NAME);
if (process.platform !== 'win32' && !wsl) {
  console.error('The interface tests need Windows, or WSL on it: Paperview works with Windows paths.');
  process.exit(1);
}

// Windows' name for a path, and where this side finds Windows' temp folder.
const win = (p) => (wsl ? execFileSync('wslpath', ['-w', p]).toString().trim() : p);
const temp = wsl
  ? execFileSync('wslpath', [execFileSync('cmd.exe', ['/c', 'echo %TEMP%'], { cwd: '/mnt/c', stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()]).toString().trim()
  : os.tmpdir();
const base = path.join(temp, 'paperview-ui-tests');

const dir = path.join(base, 'run-' + process.pid);
fs.mkdirSync(path.join(dir, 'docs'), { recursive: true });
await makeFixtures(path.join(dir, 'docs'));

const config = { docs: win(path.join(dir, 'docs')), userData: win(path.join(dir, 'settings')), out: win(dir), only: process.argv[2] || '' };
let exe, args;
if (wsl) {
  const built = path.join(root, 'dist', 'win-unpacked');
  if (!fs.existsSync(built)) {
    console.error('Run pnpm build:win first: these tests run the app it makes.');
    process.exit(1);
  }
  const { version } = require('electron/package.json');
  const runtime = path.join(base, 'electron-' + version);
  if (!fs.existsSync(path.join(runtime, 'complete'))) {
    fs.rmSync(runtime, { recursive: true, force: true });
    fs.cpSync(built, runtime, { recursive: true, filter: (p) => path.basename(p) !== 'app.asar' && path.basename(p) !== 'app-update.yml' });
    fs.writeFileSync(path.join(runtime, 'complete'), '');
  }
  const app = path.join(runtime, 'resources', 'app');
  fs.rmSync(app, { recursive: true, force: true });
  fs.mkdirSync(app);
  for (const f of ['driver.js', 'cases.js']) fs.copyFileSync(path.join(here, f), path.join(app, f));
  fs.writeFileSync(path.join(app, 'package.json'), JSON.stringify({ name: 'paperview-ui-tests', version: '0.0.0', main: 'driver.js' }));
  fs.copyFileSync(process.env.PAPERVIEW_ASAR || path.join(built, 'resources', 'app.asar'), path.join(dir, 'paperview.asar'));
  config.app = win(path.join(dir, 'paperview.asar'));
  exe = path.join(runtime, 'Paperview.exe');
  args = [];
} else {
  config.app = root;
  exe = require('electron');
  args = [path.join(here, 'driver.js')];
}
fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(config));

const child = spawn(exe, [...args, config.docs, '--ui-config=' + win(path.join(dir, 'config.json'))], { cwd: dir, stdio: 'ignore' });
await new Promise((resolve) => child.on('exit', resolve).on('error', (e) => { console.error(e.message); resolve(); }));

// Windows programs started from WSL can't always write to its terminal, so the report is a file.
const report = path.join(dir, 'report.txt');
const text = fs.existsSync(report) ? fs.readFileSync(report, 'utf8') : 'not ok - the app did not start\n';
process.stdout.write(text);
const passed = /^ok - all /m.test(text);
if (passed) fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
else console.log(`Pictures of the window when each failed: ${dir}`);
process.exit(passed ? 0 : 1);
