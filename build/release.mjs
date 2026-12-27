// Releases the version in package.json: pnpm release <notes.md>
//
// It builds the committed code for Windows and Linux and checks the Linux build. Then it runs both
// window tests while the downloads upload to a draft, which nobody else can see. Only if everything
// passes does it push main, publish the draft and install the new version here.
// `pnpm release --check` does the building and testing only.
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';

const root = path.join(import.meta.dirname, '..');
process.chdir(root);
const about = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const { version } = about, tag = 'v' + version;
const [arg] = process.argv.slice(2);
const check = arg === '--check';
const files = ['Paperview-Setup.exe', 'Paperview-Setup.exe.blockmap', 'latest.yml', 'Paperview-portable.zip'].map((f) => 'dist/' + f)
  .concat(['Paperview-amd64.deb', 'Paperview-x86_64.rpm', 'Paperview-x86_64.AppImage', 'latest-linux.yml'].map((f) => 'dist-linux/' + f));
const logs = 'node_modules/.cache/release', builtFrom = 'dist/.built-from';
fs.mkdirSync(logs, { recursive: true });

const run = (...args) => execFileSync(args[0], args.slice(1), { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
const began = Date.now();
const say = (text) => console.log(`${String(Math.round((Date.now() - began) / 1000)).padStart(4)} s  ${text}`);
const stop = (text) => { console.error('Stopped: ' + text); process.exit(1); };

// Runs a command with its output in a log, and says how it went. Resolves to whether it passed.
function job(name, command, signal) {
  const log = path.join(logs, name.replaceAll(' ', '-') + '.log'), out = fs.openSync(log, 'w'), start = Date.now();
  return new Promise((resolve) => {
    const child = spawn(command[0], command.slice(1), { stdio: ['ignore', out, out], signal });
    child.on('error', () => {});  // close follows
    child.on('close', (code) => {
      fs.closeSync(out);
      const passed = code === 0;
      if (!signal?.aborted) say(`${passed ? 'ok' : 'FAILED'}  ${name}, ${Math.round((Date.now() - start) / 1000)} s`);
      if (!passed && !signal?.aborted) console.log(fs.readFileSync(log, 'utf8').trimEnd().split('\n').slice(-15).join('\n') + `\nAll of it: ${log}`);
      resolve(passed);
    });
  });
}
const release = () => { try { return JSON.parse(run('gh', 'release', 'view', tag, '--json', 'isDraft,assets')); } catch (e) { if (/not found/i.test(e.stderr)) return null; throw e; } };
const dropDraft = () => { if (release()?.isDraft) run('gh', 'release', 'delete', tag, '--yes'); };

// ---------- before starting ----------

const commit = run('git', 'rev-parse', 'HEAD');
const unchanged = () => run('git', 'rev-parse', 'HEAD') === commit && !run('git', 'status', '--porcelain');
if (!unchanged()) stop('there are changes that aren\'t committed.');
if (!check) {
  if (!arg || !fs.existsSync(arg)) stop('name the file with the release notes: pnpm release <notes.md>');
  if (run('git', 'branch', '--show-current') !== 'main') stop('not on main.');
  run('git', 'fetch', '--tags', 'origin');
  try { run('git', 'merge-base', '--is-ancestor', 'origin/main', commit); } catch { stop('GitHub\'s main has commits that aren\'t here.'); }
  const there = release();
  if (there && !there.isDraft) stop(`${version} is already released.`);
  dropDraft();  // from a run that failed
}

// ---------- building and testing ----------

const kept = [builtFrom, ...files].every((f) => fs.existsSync(f)) && fs.readFileSync(builtFrom, 'utf8') === commit;
say(kept ? `${version} was already built from this commit` : `building ${version}`);
const first = await Promise.all([job('unit tests', ['pnpm', 'test']), kept || job('build', ['sh', '-c', 'pnpm build:win --zip && pnpm build:linux'])]);
if (!first.every(Boolean)) process.exit(1);
if (!unchanged()) stop('something changed while it was building.');
for (const feed of ['dist/latest.yml', 'dist-linux/latest-linux.yml']) assert.match(fs.readFileSync(feed, 'utf8'), new RegExp(`^version: ${version.replaceAll('.', '\\.')}$`, 'm'));
fs.writeFileSync(builtFrom, commit);
if (!await job('Linux checks', ['pnpm', 'test:linux'])) process.exit(1);  // by themselves, as they'd slow the next ones down

// A failed test ends the upload, but the other test still finishes, to clean up after itself.
const uploading = new AbortController();
const test = (name, script) => job(name, ['pnpm', script]).then((passed) => { if (!passed) uploading.abort(); return passed; });
const upload = check || job('upload', ['gh', 'release', 'create', tag, ...files, '--draft', '--title', `Paperview ${version}`, '--notes-file', arg], uploading.signal);
const second = await Promise.all([test('interface tests', 'test:ui'), test('update test', 'test:update'), upload]);
if (check) process.exit(second.every(Boolean) ? 0 : 1);
const give = (text) => { dropDraft(); stop(text + ' Nothing was published.'); };
if (!second.every(Boolean)) give('not everything passed.');
if (!unchanged()) give('something changed while it was testing.');
const { assets } = release();
for (const file of files) {
  const sum = 'sha256:' + createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  if (assets.find((a) => a.name === path.basename(file))?.digest !== sum) give(`${file} didn't arrive as it is here.`);
}

// ---------- publishing ----------

run('git', 'push', 'origin', `${commit}:main`);
run('gh', 'release', 'edit', tag, '--draft=false', '--latest', '--target', commit);
run('git', 'fetch', '--tags', 'origin');
assert.equal(run('git', 'rev-parse', `${tag}^{commit}`), commit, 'the tag is on the commit that was built');
// What installed copies read to find a new version. GitHub can take a moment to change it.
const feed = about.repository.url.replace(/\.git$/, '') + '/releases/latest/download/latest.yml';
for (let i = 0; ; i++) {
  const now = await fetch(feed).then((r) => r.text(), () => '');
  if (now === fs.readFileSync('dist/latest.yml', 'utf8')) break;
  if (i === 30) stop(`${version} is published, but ${feed} doesn't give it yet. It isn't installed here.`);
  await new Promise((r) => setTimeout(r, 2000));
}
say(`${version} is out`);
const cache = 'node_modules/.cache/update-test';
for (const name of fs.readdirSync(`${cache}/tested`)) {
  fs.rmSync(`${cache}/${name}`, { recursive: true, force: true });
  fs.renameSync(`${cache}/tested/${name}`, `${cache}/${name}`);
}
if (!await job('install here', ['pnpm', 'install:win'])) stop(`${version} is published, but isn't installed here.`);
