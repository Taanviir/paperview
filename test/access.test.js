// What the page may read: only inside places the user opened. And save paths: once each.
const assert = require('assert');
const path = require('path');
const { Access, Chosen, within } = require('../src/access.js');

const win = (places = [], opts = {}) => new Access(places, { paths: path.win32, ...opts });

{
  const a = win();
  assert.strictEqual(a.allows('C:\\Users\\me\\Docs\\a.pdf'), false, 'nothing is allowed until something is opened');
  a.grantFolder('C:\\Users\\me\\Docs');
  assert.ok(a.allows('C:\\Users\\me\\Docs\\a.pdf'));
  assert.ok(a.allows('C:\\Users\\me\\Docs\\sub\\deep\\b.docx'));
  assert.ok(a.allows('c:\\users\\ME\\docs\\a.pdf'), 'Windows paths ignore case');
  assert.ok(a.allows('C:\\Users\\me\\Docs'), 'the folder itself, for listing it');
  assert.ok(!a.allows('C:\\Users\\me\\Docs2\\a.pdf'), 'a folder whose name starts the same is another folder');
  assert.ok(!a.allows('C:\\Users\\me\\Docs\\..\\secret.pdf'), '.. cannot climb out');
  assert.ok(!a.allows('C:\\Users\\me\\a.pdf'));
  assert.ok(!a.allows(''), 'empty');
  assert.ok(!a.allows(null), 'not a string');
}

{
  const a = win([], { limit: 2 });
  a.setPins(['C:\\Pinned']);
  for (const n of [1, 2, 3]) a.grantFolder('C:\\Opened' + n);
  assert.ok(!a.allows('C:\\Opened1\\a.pdf'), 'the oldest opened folder is forgotten');
  assert.ok(a.allows('C:\\Pinned\\a.pdf'), 'a pinned one is not');
  assert.deepStrictEqual(a.list(), ['C:\\Opened2', 'C:\\Opened3'], 'and is not listed as opened');
  a.setPins([]);
  assert.ok(!a.allows('C:\\Pinned\\a.pdf'));
}

{
  const a = win();
  a.grantFile('C:\\Users\\me\\Downloads\\contract.pdf');
  assert.ok(a.allows('C:\\Users\\me\\Downloads\\other.docx'), 'opening a file allows the files next to it');
  assert.ok(!a.allows('C:\\Users\\me\\Desktop\\x.pdf'));
}

{
  const a = win();
  a.grantFolder('\\\\wsl.localhost\\Ubuntu\\home\\tanas');
  assert.ok(a.allows('\\\\wsl.localhost\\Ubuntu\\home\\tanas\\notes\\a.md'));
  assert.ok(!a.allows('\\\\wsl.localhost\\Ubuntu\\etc\\passwd'));
  assert.ok(!a.allows('\\\\wsl.localhost\\Debian\\home\\tanas\\a.md'), 'another distribution');
}

{
  const a = win([], { limit: 3 });
  for (const d of ['C:\\a', 'C:\\b', 'C:\\c', 'C:\\d']) a.grantFolder(d);
  a.grantFolder('C:\\b');
  a.grantFolder('C:\\e');
  assert.ok(a.allows('C:\\b\\x.pdf'), 'opening a place again makes it the newest');
  assert.ok(!a.allows('C:\\c\\x.pdf'));
  assert.deepStrictEqual(win(a.list()).list(), a.list(), 'the list survives being saved and loaded');
}

{
  const a = new Access([], { paths: path.posix });
  a.grantFolder('/home/me/docs');
  assert.ok(a.allows('/home/me/docs/a.pdf'));
  assert.ok(!a.allows('/home/me/Docs/a.pdf'), 'Linux paths keep case');
}

{
  const a = win(['\\\\wsl.localhost\\Ubuntu\\', '\\\\wsl.localhost\\Ubuntu\\mnt']);
  assert.ok(a.allows('\\\\wsl.localhost\\Ubuntu\\home\\me\\a.md'));
  assert.ok(a.allows('\\\\wsl.localhost\\Ubuntu\\mnt\\data\\a.md'), 'a mount that is not a Windows drive');
  for (const p of ['mnt\\c\\a.md', 'mnt\\c', 'mnt.\\c\\a.md', 'home\\..\\mnt\\c\\a.md']) {
    assert.ok(!a.allows('\\\\wsl.localhost\\Ubuntu\\' + p), 'the root does not open the Windows drives: ' + p);
  }
  a.grantFolder('\\\\wsl.localhost\\Ubuntu\\mnt\\c\\Docs');
  assert.ok(a.allows('\\\\wsl.localhost\\Ubuntu\\mnt\\c\\Docs\\a.md'), 'unless that folder itself was opened');
  assert.ok(!a.allows('\\\\wsl.localhost\\Ubuntu\\mnt\\c\\a.md'));
}

assert.ok(!win(['\\\\wsl$\\Ubuntu\\']).allows('\\\\wsl$\\Ubuntu/mnt/c/a.md'), 'nor by the other name of WSL');
assert.ok(!win(['\\\\wsl$\\Ubuntu\\Docs']).allows('\\\\wsl$\\Ubuntu\\docs\\a.md'), 'where capitals matter too');
assert.ok(within(path.resolve('/a.md'), path.resolve('/')), 'a drive\'s root ends in a separator already');
assert.ok(!within(path.resolve('/docs2/a.md'), path.resolve('/docs')));

{
  const c = new Chosen();
  assert.throws(() => c.take('C:\\a.pdf'), /not chosen/, 'a path never chosen');
  c.add('C:\\a.pdf');
  c.take('C:\\a.pdf');
  assert.throws(() => c.take('C:\\a.pdf'), /not chosen/, 'each choice works once');
}

{
  const a = win(['\\\\wsl.localhost\\Ubuntu\\home\\me\\Docs']);
  assert.ok(a.allows('\\\\WSL.LOCALHOST\\ubuntu\\home\\me\\Docs\\a.md'), 'the distribution ignores case');
  assert.ok(!a.allows('\\\\wsl.localhost\\Ubuntu\\home\\me\\docs\\a.md'), 'folders inside WSL do not');
}

(async () => {
  // Links: C:\Docs\out and C:\Docs\a.pdf lead elsewhere; C:\Work is D:\Work.
  const links = { 'C:\\Docs\\out\\x.pdf': 'D:\\Secret\\x.pdf', 'C:\\Docs\\a.pdf': 'C:\\Docs\\sub\\a.pdf', 'C:\\Work': 'D:\\Work', 'C:\\Work\\b.pdf': 'D:\\Work\\b.pdf' };
  const realpath = async (p) => {
    if (p.startsWith('R:')) throw new Error('EISDIR');
    return links[p] || p;
  };
  const a = win(['C:\\Docs', 'C:\\Work', 'R:\\']);
  assert.ok(await a.reaches('C:\\Docs\\b.pdf', realpath));
  assert.ok(await a.reaches('C:\\Docs\\a.pdf', realpath), 'a link that stays inside');
  assert.ok(!(await a.reaches('C:\\Docs\\out\\x.pdf', realpath)), 'a link that leads out');
  assert.ok(await a.reaches('C:\\Work\\b.pdf', realpath), 'a folder opened through a link');
  assert.ok(await a.reaches('R:\\a.pdf', realpath), 'a drive that cannot resolve paths');
  assert.ok(!(await a.reaches('D:\\Work\\b.pdf', realpath)));

  // A folder found to be inside is remembered for a while, but links in it never are.
  let asked = 0;
  const counted = (p) => { asked++; return realpath(p); };
  const lstat = async (p) => ({ isSymbolicLink: () => p in links });
  const b = win(['C:\\Docs']);
  links['C:\\Docs\\sly.pdf'] = 'D:\\Secret\\y.pdf';
  assert.ok(await b.reaches('C:\\Docs\\b.pdf', counted, lstat));
  asked = 0;
  assert.ok(await b.reaches('C:\\Docs\\c.pdf', counted, lstat));
  assert.strictEqual(asked, 0, 'the folder is known by now');
  assert.ok(!(await b.reaches('C:\\Docs\\sly.pdf', counted, lstat)), 'a link out of a remembered folder');
  assert.ok(!(await b.reaches('C:\\Docs\\..\\x.pdf', counted, lstat)));
  asked = 0;
  assert.ok(!(await b.reaches('\\\\server\\share\\y.pdf', counted, lstat)));
  assert.strictEqual(asked, 0, 'a path outside is refused without asking the disk or a server');
  console.log('ok: reads stay inside opened places; save paths work once');
})();
