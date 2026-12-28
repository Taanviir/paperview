// Runs the interface tests (cases.js) in the real app: pnpm test:ui
//
// pnpm shots runs it with --shots instead: it opens a sample folder (shots/) and takes the
// pictures the site and the README show, into site/shots.
//
// It runs from WSL, on the packed app that build:quick or build:win just made, dist/win-unpacked, under a
// copy of its own Electron kept in Windows' temp folder. It has settings and files of its
// own, so an installed Paperview is left alone.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { makeFixtures, makeRepo } from './fixtures.mjs';
import { makeTrip } from './shots/trip.mjs';

const require = createRequire(import.meta.url);
const shots = process.argv[2] === '--shots';
const DOCS = shots ? 'Documents/Weekend trip' : 'docs';
const here = import.meta.dirname;
const root = path.join(here, '..', '..');
if (!process.env.WSL_DISTRO_NAME) {
  console.error('The interface tests run from WSL, as build:win does.');
  process.exit(1);
}
const built = path.join(root, 'dist', 'win-unpacked');
if (!fs.existsSync(built)) {
  console.error('Run pnpm build:quick first: these tests run the app it makes.');
  process.exit(1);
}

const run = (...args) => execFileSync(args[0], args.slice(1), { cwd: '/mnt/c', stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
const win = (p) => run('wslpath', '-w', p);
const temp = run('wslpath', run('cmd.exe', '/c', 'echo %TEMP%'));
const base = path.join(temp, 'paperview-ui-tests');

const dir = path.join(base, 'run-' + process.pid);
fs.mkdirSync(path.join(dir, DOCS), { recursive: true });
await (shots ? makeTrip : makeFixtures)(path.join(dir, DOCS));
const repos = fs.mkdtempSync(path.join(os.tmpdir(), 'paperview-ui-repos-'));
makeRepo(path.join(repos, 'first'));
makeRepo(path.join(repos, 'second'), false);

// The voice for reading aloud, so the tests don't download it each time.
const voice = path.join(root, 'node_modules/.cache/voice');
await require('../../src/voice/files.js').download(voice, { fetch });
fs.cpSync(voice, path.join(dir, 'settings', 'voice'), { recursive: true });

const { version } = require('electron/package.json');
const runtime = path.join(base, 'electron-' + version);
// Made again when Paperview's icon changes, which the copied exe has in it.
const complete = path.join(runtime, 'complete');
const icon = createHash('sha256').update(fs.readFileSync(path.join(root, 'build', 'icon.ico'))).digest('hex');
if (!fs.existsSync(complete) || fs.readFileSync(complete, 'utf8') !== icon) {
  fs.rmSync(runtime, { recursive: true, force: true });
  fs.cpSync(built, runtime, { recursive: true, filter: (p) => !['app.asar', 'app-update.yml'].includes(path.basename(p)) });
  fs.writeFileSync(complete, icon);
}
// One that can't be read would stop the app at its start, with an error window on the screen.
for (const f of ['driver.js', shots ? 'shots/shots.js' : 'cases.js']) execFileSync(process.execPath, ['--check', path.join(here, f)], { stdio: 'inherit' });
const app = path.join(runtime, 'resources', 'app');
fs.rmSync(app, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });  // Windows can hold on to the last run's for a moment
fs.mkdirSync(app);
fs.copyFileSync(path.join(here, 'driver.js'), path.join(app, 'driver.js'));
fs.copyFileSync(path.join(here, shots ? 'shots/shots.js' : 'cases.js'), path.join(app, 'cases.js'));
// The packed app leaves out the one that Node can load.
fs.copyFileSync(path.join(root, 'node_modules', 'pdf-lib', 'dist', 'pdf-lib.min.js'), path.join(app, 'pdf-lib.min.js'));
fs.copyFileSync(path.join(root, 'node_modules', 'jszip', 'dist', 'jszip.min.js'), path.join(app, 'jszip.min.js'));
fs.writeFileSync(path.join(app, 'package.json'), JSON.stringify({ name: 'paperview-ui-tests', version: '0.0.0', main: 'driver.js' }));
// PAPERVIEW_ASAR: another build to test.
const asar = process.env.PAPERVIEW_ASAR || path.join(built, 'resources', 'app.asar');
fs.copyFileSync(asar, path.join(dir, 'paperview.asar'));
fs.cpSync(asar + '.unpacked', path.join(dir, 'paperview.asar.unpacked'), { recursive: true });

const config = {
  app: win(path.join(dir, 'paperview.asar')), docs: win(path.join(dir, DOCS)), userData: win(path.join(dir, 'settings')),
  repo: win(path.join(repos, 'first')), out: win(dir), only: shots ? '' : process.argv[2] || '',
};
fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(config));
const child = spawn(path.join(runtime, 'Paperview.exe'), [config.docs, '--ui-config=' + win(path.join(dir, 'config.json'))], { cwd: dir, stdio: 'ignore' });
await new Promise((resolve) => child.on('exit', resolve).on('error', (e) => { console.error(e.message); resolve(); }));
fs.rmSync(repos, { recursive: true, force: true });

// Windows programs started from WSL can't always write to its terminal, so the report is a file.
const report = path.join(dir, 'report.txt');
const text = fs.existsSync(report) ? fs.readFileSync(report, 'utf8') : 'not ok - the app did not start\n';
process.stdout.write(text);
const passed = /^ok - all /m.test(text);
if (shots && passed) fs.cpSync(path.join(dir, 'shots'), path.join(root, 'site', 'shots'), { recursive: true });
if (passed) fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
else console.log(`Pictures of the window when each failed: ${dir}`);
process.exit(passed ? 0 : 1);
