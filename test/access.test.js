// What the page may read: only inside places the user opened. And save paths: once each.
const assert = require('assert');
const path = require('path');
const { Access, Chosen, isWslPath } = require('../src/access.js');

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
  assert.ok(!a.allows('C:\\a\\x.pdf'), 'the oldest place is forgotten past the limit');
  assert.ok(a.allows('C:\\d\\x.pdf'));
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

assert.ok(isWslPath('\\\\wsl.localhost\\Ubuntu\\home'));
assert.ok(isWslPath('\\\\wsl$\\Ubuntu'));
assert.ok(!isWslPath('C:\\wsl.localhost'));
assert.ok(!isWslPath('\\\\server\\share'));

{
  const c = new Chosen();
  assert.throws(() => c.take('C:\\a.pdf'), /not chosen/, 'a path never chosen');
  c.add('C:\\a.pdf');
  c.take('C:\\a.pdf');
  assert.throws(() => c.take('C:\\a.pdf'), /not chosen/, 'each choice works once');
}

console.log('ok: reads stay inside opened places; save paths work once');
