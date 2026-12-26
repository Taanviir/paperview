// The paths typed in the Open panel, to Windows paths and back.
const assert = require('assert');
const { toWindows, fromWindows, split, asFolder, parent } = require('../src/picker/paths.js');

const w = (text, want, distro = 'Ubuntu') => assert.strictEqual(toWindows(text, distro), want, text);
w('/home/me/', '\\\\wsl.localhost\\Ubuntu\\home\\me\\');
w('/', '\\\\wsl.localhost\\Ubuntu\\');
w('/home', null, null);
w('/mnt/c/Users/', 'C:\\Users\\');
w('/mnt/c', 'C:\\');
w('/mnt/cache/', '\\\\wsl.localhost\\Ubuntu\\mnt\\cache\\');
w('c:', 'c:\\');
w('C:/Users/me', 'C:\\Users\\me');
w('\\\\server\\share\\', '\\\\server\\share\\');
w('downloads', null);

assert.strictEqual(toWindows('/mnt/c/Users/', null, true), '/mnt/c/Users/', 'on Linux itself, paths stay as they are');
assert.strictEqual(toWindows('downloads', null, true), null);

assert.deepStrictEqual(fromWindows('\\\\wsl.localhost\\Ubuntu\\home\\me'), { distro: 'Ubuntu', text: '/home/me' });
assert.deepStrictEqual(fromWindows('\\\\wsl$\\Debian'), { distro: 'Debian', text: '/' });
assert.deepStrictEqual(fromWindows('C:\\Docs'), { distro: null, text: 'C:\\Docs' });

assert.deepStrictEqual(split('/home/me/a\\b'), ['/home/me/', 'a\\b'], 'a backslash is part of a Linux name');
assert.deepStrictEqual(split('C:\\Docs/x'), ['C:\\Docs/', 'x']);
assert.deepStrictEqual(split('docs'), ['', 'docs']);
assert.strictEqual(asFolder('C:\\Docs'), 'C:\\Docs\\');
assert.strictEqual(asFolder('/home/'), '/home/');

for (const [at, up] of [['C:\\Docs\\', 'C:\\'], ['C:\\', null], ['/home/me/', '/home/'], ['/home/', '/'], ['/', null],
  ['\\\\server\\share\\a\\', '\\\\server\\share\\'], ['\\\\server\\share\\', null]]) assert.strictEqual(parent(at), up, at);

console.log('ok: typed Windows and WSL paths lead to the right folders');
