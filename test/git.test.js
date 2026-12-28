// What changed in a repository, as Git tells it, and that a repository can't run anything.
const assert = require('assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { leadsToShare, repoOf, changesIn, contentOf } = require('../src/git.js');

(async () => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'paperview-git-')));
  try {
    const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd: dir, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
    const put = (name, text) => { fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true }); fs.writeFileSync(path.join(dir, name), text); };
    git('init', '-q', '-b', 'main');
    put('first.txt', 'one\n');
    assert.deepEqual((await changesIn(dir)).files.map((f) => f.kind), ['new'], 'before any commit everything is new');
    for (const name of ['edited.txt', 'staged.txt', 'gone.txt', 'moved.txt', 'same.txt', 'untracked again.txt']) put(name, `${name} as it was\n`.repeat(5));
    git('add', '.');
    git('commit', '-q', '-m', 'First');
    assert.deepEqual((await changesIn(dir)).files, []);

    put('edited.txt', 'different\n');
    put('staged.txt', 'different too\n'); git('add', 'staged.txt');
    fs.unlinkSync(path.join(dir, 'gone.txt'));
    git('mv', 'moved.txt', 'its new name.txt');
    git('rm', '-q', '--cached', 'untracked again.txt');
    put('deep/er/añadido 文件.txt', 'new\n');
    put('added then gone.txt', 'x'); git('add', 'added then gone.txt'); fs.unlinkSync(path.join(dir, 'added then gone.txt'));
    const now = await changesIn(dir);
    assert.equal(now.branch, 'main');
    assert.match(now.head, /^[0-9a-f]{40}/);
    const kinds = Object.fromEntries(now.files.map((f) => [path.relative(dir, f.path), f.kind]));
    assert.deepEqual(kinds, { 'edited.txt': 'edited', 'staged.txt': 'edited', 'gone.txt': 'deleted', 'its new name.txt': 'edited', 'untracked again.txt': 'edited', 'deep/er/añadido 文件.txt': 'new' });
    const letters = Object.fromEntries(now.files.map((f) => [path.relative(dir, f.path), f.letter]));
    assert.deepEqual(letters, { 'edited.txt': 'M', 'staged.txt': 'M', 'gone.txt': 'D', 'its new name.txt': 'R', 'untracked again.txt': 'M', 'deep/er/añadido 文件.txt': 'U' });
    git('add', 'deep');
    assert.equal((await changesIn(dir)).files.find((f) => f.kind === 'new').letter, 'A');
    const before = async (name) => (await contentOf(dir, now.files.find((f) => f.path === path.join(dir, name)).before)).toString();
    assert.equal(await before('gone.txt'), 'gone.txt as it was\n'.repeat(5));
    assert.equal(await before('its new name.txt'), 'moved.txt as it was\n'.repeat(5), 'a moved file is compared with what it was');
    await assert.rejects(contentOf(dir, '--help'), /Not an object/);

    // Deleted in one branch and changed in the other, a file is still there until that's settled.
    const torn = (...args) => git('-C', 'torn', ...args);
    git('init', '-q', '-b', 'main', 'torn');
    put('torn/a.txt', 'one\n'); torn('add', '.'); torn('commit', '-q', '-m', 'First');
    torn('checkout', '-q', '-b', 'other'); torn('rm', '-q', 'a.txt'); torn('commit', '-q', '-m', 'Deleted');
    torn('checkout', '-q', 'main'); put('torn/a.txt', 'two\n'); torn('commit', '-q', '-a', '-m', 'Changed');
    assert.throws(() => torn('merge', 'other'));
    assert.deepEqual((await changesIn(path.join(dir, 'torn'))).files.map((f) => [f.kind, f.letter]), [['edited', '!']]);
    fs.rmSync(path.join(dir, 'torn'), { recursive: true });

    assert.equal(await repoOf(path.join(dir, 'deep', 'er')), dir);
    assert.equal(await repoOf(os.tmpdir()), null);

    // On Windows a path to a share, wherever the repository has it, would send the user's sign-in there.
    assert.equal(await leadsToShare(dir), false);
    const inGit = (name) => path.join(dir, '.git', name), config = fs.readFileSync(inGit('config'));
    const leads = async (what, name, text) => {
      const was = fs.existsSync(inGit(name)) && fs.readFileSync(inGit(name));
      fs.appendFileSync(inGit(name), text);
      assert.equal(await leadsToShare(dir), true, what);
      was ? fs.writeFileSync(inGit(name), was) : fs.unlinkSync(inGit(name));
    };
    for (const value of ['//bad/share/x', '\\\\\\\\bad\\\\share\\\\x', '"//bad/share/x"', ':(optional)//bad/share/x']) await leads(value, 'config', `[core]\n\texcludesFile = ${value}\n`);
    await leads('folders of objects', 'objects/info/alternates', '//bad/share/objects\n');
    await leads('folders another worktree shares', 'commondir', '//bad/share/.git\n');
    fs.writeFileSync(inGit('more'), '[include]\n\tpath = evenmore\n');
    fs.writeFileSync(inGit('evenmore'), '[core]\n\tattributesFile = //bad/share/x\n');
    await leads('settings in other files', 'config', '[include]\n\tpath = more\n');
    git('remote', 'add', 'office', '//files/share/repo.git');
    assert.equal(await leadsToShare(dir), false, 'a remote is only for what goes online');
    fs.writeFileSync(inGit('config'), config);
    const linked = path.join(dir, 'linked');
    fs.mkdirSync(linked);
    fs.writeFileSync(path.join(linked, '.git'), 'gitdir: //bad/share/.git\n');
    assert.equal(await leadsToShare(linked), true);
    fs.writeFileSync(path.join(linked, '.git'), 'gitdir: ../.git\n');
    assert.equal(await leadsToShare(linked), false);
    fs.rmSync(linked, { recursive: true });

    // Git looks at these as well: a repository inside this one, and what its list of files names.
    const inner = (name) => path.join(dir, 'in', 'ner', name);
    fs.mkdirSync(inner('.git'), { recursive: true });
    fs.writeFileSync(inner('.git/commondir'), '//bad/share/.git');
    assert.equal(await leadsToShare(dir), true, 'what one inside it shares');
    fs.rmSync(inner('.git'), { recursive: true });
    fs.writeFileSync(inner('.git'), 'gitdir: //bad/share/x\n');
    assert.equal(await leadsToShare(dir), true, 'where one inside it is kept');
    fs.writeFileSync(inner('.git'), 'gitdir: ../../.git\n');
    assert.equal(await leadsToShare(dir), false);
    fs.rmSync(path.join(dir, 'in'), { recursive: true });
    const index = fs.readFileSync(inGit('index')), swap = (b, a, c) => { const i = b.indexOf(a); assert(i > 0); const out = Buffer.from(b); out.write(c, i); return out; };
    for (const version of ['2', '4']) {
      git('update-index', '--index-version', version);
      assert.equal(await leadsToShare(dir), false);
      fs.writeFileSync(inGit('index'), swap(fs.readFileSync(inGit('index')), 'edited.txt', '//bad/a/b'.padEnd(10, 'x')));
      assert.equal(await leadsToShare(dir), true, `a path in its list of files, version ${version}`);
      fs.writeFileSync(inGit('index'), index);
    }
    git('update-index', '--split-index');
    assert.equal(await leadsToShare(dir), false);
    const [shared] = fs.readdirSync(path.join(dir, '.git')).filter((n) => n.startsWith('sharedindex.'));
    fs.chmodSync(inGit(shared), 0o644);
    fs.writeFileSync(inGit(shared), swap(fs.readFileSync(inGit(shared)), 'edited.txt', '//bad/a/bx'));
    assert.equal(await leadsToShare(dir), true, 'the shared part of that list');
    fs.unlinkSync(inGit(shared));
    fs.writeFileSync(inGit('index'), index);

    // A repository from anywhere can name programs for Git to run. Plain Git runs each of these.
    const ran = path.join(dir, '.git', 'ran');
    git('config', 'core.fsmonitor', `touch '${ran}-monitor'; false`);
    git('config', 'filter.bad = name.clean', `touch '${ran}-filter'; cat`);
    git('config', 'filter.trap.clean', `touch '${ran}-filter'; cat`);
    git('config', 'filter.other.process', `touch '${ran}-process'; cat`);
    put('.gitattributes', '*.txt filter=trap\nits* filter=other\n');
    put('same.txt', 'same.txt as it was\n'.repeat(5));  // a new time, so Git reads it again
    put('its new name.txt', 'moved.txt as it was\n'.repeat(5));
    execFileSync('git', ['--no-optional-locks', 'status'], { cwd: dir, stdio: 'ignore' });
    const left = () => fs.readdirSync(path.join(dir, '.git')).filter((n) => n.startsWith('ran-'));
    assert.deepEqual(left().sort(), ['ran-filter', 'ran-monitor', 'ran-process'], 'the trap works on plain Git');
    left().forEach((n) => fs.unlinkSync(path.join(dir, '.git', n)));
    assert((await changesIn(dir)).files.length > 5);
    assert.deepEqual(left(), [], 'nothing the repository names is run');
    console.log('ok - what changed in a repository is found, and it can\'t run anything');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
})();
