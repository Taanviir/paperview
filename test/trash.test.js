// Deleting for good takes what was named, and nothing it leads to.
const assert = require('assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { hasBin, deleteForGood, outermost } = require('../src/trash.js');

(async () => {
  assert(hasBin('C:\\Users\\me\\a.txt') && !hasBin('\\\\wsl.localhost\\Ubuntu\\home\\me\\a.txt') && !hasBin('\\\\server\\share\\a.txt'));
  assert.deepEqual(outermost(['/a/b', '/a/b/c.txt', '/a/bc', '/a/b/d/e']), ['/a/b', '/a/bc']);

  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'paperview-trash-')));
  try {
    const at = (...names) => path.join(dir, ...names);
    fs.mkdirSync(at('keep')); fs.writeFileSync(at('keep', 'precious.txt'), 'x');
    fs.mkdirSync(at('go', 'deep'), { recursive: true }); fs.writeFileSync(at('go', 'deep', 'a.txt'), 'x');
    fs.symlinkSync(at('keep'), at('go', 'link'));
    fs.symlinkSync(at('keep'), at('link'));
    // The command WSL gets, run here. Names that a shell or rm would take for something else, with the
    // letters Windows sees for those it can't have in a name.
    const names = ['go', 'link', '-rf', 'a b\'"$(touch oops)*.txt', 'new\nline', '*'];
    for (const n of names.slice(2)) fs.writeFileSync(at(n), 'x');
    const { platform } = process, fromWindows = (p) => '\\\\wsl.localhost\\Ubuntu' + p.replace(/["*\n]/g, (c) => String.fromCharCode(0xf000 + c.charCodeAt(0))).replaceAll('/', '\\');
    Object.defineProperty(process, 'platform', { value: 'win32' });
    for (const n of names) await deleteForGood(fromWindows(at(n)), async (_where, program, args, { input }) => execFileSync(program, args, { cwd: '/', input }));
    // Never run here: it would delete the real one.
    for (const p of ['/home', '/home/me/\uf02e\uf02e/you']) await assert.rejects(deleteForGood(fromWindows(p), async () => {}), /part of Linux itself/);
    Object.defineProperty(process, 'platform', { value: platform });
    assert.deepEqual(fs.readdirSync(dir), ['keep']);
    assert.deepEqual(fs.readdirSync(at('keep')), ['precious.txt'], 'what a link led to is still there');
    fs.writeFileSync(at('plain.txt'), 'x');
    await deleteForGood(at('plain.txt'));
    assert(!fs.existsSync(at('plain.txt')));
    await assert.rejects(deleteForGood(at('plain.txt')));
    console.log('ok - deleting takes what was named and nothing else');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
})();
