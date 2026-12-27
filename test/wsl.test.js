// The WSL distributions are read from the registry, by Windows' own program. In one, Linux is asked
// about files, which Windows sees by other names.
const assert = require('assert');
const childProcess = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

(async () => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'paperview-wsl-'))), { execFile } = childProcess;
  Object.defineProperty(process, 'platform', { value: 'win32' });
  const ran = [];
  childProcess.execFile = (file, args, options, done) => {
    ran.push(file);
    // What WSL gets, run here.
    if (file.endsWith('wsl.exe')) return execFile(args[5], args.slice(6), { ...options, cwd: args[3] }, done);
    const one = (id, name, uid) => `HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Lxss\\{${id}}\r\n    DistributionName    REG_SZ    ${name}\r\n    DefaultUid    REG_DWORD    ${uid}\r\n\r\n`;
    done(null, Buffer.from(`\r\nHKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Lxss\r\n    DefaultDistribution    REG_SZ    {b}\r\n\r\n${one('a', 'Debian', '0x0')}${one('b', 'Ubuntu 24.04', '0x3e8')}${one('c', 'docker-desktop', '0x0')}`));
  };
  const at = (name) => `${dir}/${name}`, git = (...args) => childProcess.execFileSync('git', args, { cwd: at('a:b'), stdio: 'ignore' });
  const { wslDistros, timesInWsl, holdingInWsl } = require('../src/wsl.js');
  const { changesIn, ignoredIn } = require('../src/git.js');
  const { join, relative, sep } = path;
  Object.assign(path, { join: path.win32.join, relative: path.win32.relative, sep: '\\' });
  try {
    assert.deepStrictEqual((await wslDistros()).map(({ name, uid }) => [name, uid]), [['Ubuntu 24.04', 1000], ['Debian', 0]], 'the default one first');
    // Windows looks for a bare name in the current folder first, which can be the one a document is in.
    assert(ran.length && ran.every((file) => path.win32.isAbsolute(file)), String(ran));

    const seen = '\\\\wsl.localhost\\Ubuntu' + dir.replaceAll('/', '\\'), folder = seen + '\\a\uf03ab', note = folder + '\\10\uf03a30 \uf05c.md';
    fs.mkdirSync(at('a:b/locked'), { recursive: true });
    fs.writeFileSync(at('a:b/10:30 \\.md'), 'x');
    fs.writeFileSync(at('a:b/12:00.txt'), Buffer.from('\ufefffor', 'utf16le').swap16());
    fs.chmodSync(at('a:b/locked'), 0);
    // A folder that can't be read doesn't hide the others.
    assert.deepStrictEqual([...(await timesInWsl(folder)).keys()].sort(), [note, folder + '\\12\uf03a00.txt']);
    assert.deepStrictEqual([...await holdingInWsl([note, folder + '\\12\uf03a00.txt'], 'for')], [folder + '\\12\uf03a00.txt'], 'UTF-16 is left to Paperview');
    fs.chmodSync(at('a:b/locked'), 0o700);

    git('init', '-q');
    assert.deepStrictEqual((await changesIn(folder)).files.map((f) => f.path), [folder + '\\12\uf03a00.txt']);
    fs.writeFileSync(at('a:b/.gitignore'), '10*');
    assert.deepStrictEqual(await ignoredIn(folder, [note]), [note]);
  } finally {
    Object.assign(path, { join, relative, sep });
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log('ok - WSL distributions are listed, and what Linux says of files there goes by the names Windows has');
})();
