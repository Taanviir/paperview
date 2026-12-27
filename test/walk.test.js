// Reading folder trees, and finding a folder by a few letters of its name.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { walk, skipDir } = require('../src/walk.js');
const { nameScore } = require('../src/renderer/fuzzy.js');

// Node ends without an error when what it waits for never comes.
process.exitCode = 1;
(async () => {
  const top = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-walk-'));
  for (const d of ['a/b/c', 'd', '.git/x', 'node_modules/y']) fs.mkdirSync(path.join(top, d), { recursive: true });
  const seen = [];
  const each = (dir, entries) => { seen.push(path.relative(top, dir)); return entries.filter((e) => e.isDirectory() && !skipDir(e.name)).map((e) => e.name); };
  assert.strictEqual(await walk([top], each, { atOnce: 1 }), true);
  assert.deepStrictEqual(seen, ['', 'a', 'd', path.join('a', 'b'), path.join('a', 'b', 'c')], 'nearest folders first');
  seen.length = 0;
  assert.strictEqual(await walk([top], each, { max: 2 }), false, 'says when it stopped early');
  assert.strictEqual(seen.length, 2);
  assert.strictEqual(await walk([path.join(top, 'gone')], () => []), true);
  await assert.rejects(walk([top], () => { throw new Error('mine'); }), /mine/, 'what goes wrong in each comes out');
  fs.rmSync(top, { recursive: true });

  const dirs = ['/home/me/projects/hackathon-task', '/home/me/projects/hackathon-task/studio', '/home/me/hat/rack', '/home/me/deep/er/projects', '/home/me/projects', '/home/me/after', '/home/me/my-after-notes', '/home/me/work/projects/ethreatslite', '/home/me/work/projects/ethreatslite/bench/bench/results/lite-pass1'];
  const best = (q) => dirs.map((d) => [nameScore(q, d), d]).filter(([s]) => s >= 0).sort((x, y) => y[0] - x[0]).map(([, d]) => d);
  assert.strictEqual(best('hack')[0], dirs[0]);
  assert.strictEqual(best('projects')[0], '/home/me/projects', 'the shorter path wins');
  assert.strictEqual(best('after')[0], '/home/me/after', 'the whole name wins');
  assert.strictEqual(best('hackstudio')[0], dirs[1], 'letters can span the path');
  assert.strictEqual(best('hackathon projects studio')[0], dirs[1], 'or be words from it');
  assert.strictEqual(best('lite')[0], '/home/me/work/projects/ethreatslite', 'near the top beats buried deep');
  const files = ['shots/after-agent-5-feedback-for-admins.png', 'lite/apps/hunt/test/admin.test.ts', 'lite/web/src/admin-panel.css'];
  assert.deepStrictEqual(files.toSorted((a, b) => nameScore('admin', b) - nameScore('admin', a)), [files[1], files[2], files[0]], 'a name that starts with it comes first');
  assert.deepStrictEqual(best('zzz'), []);
  process.exitCode = 0;
  console.log('ok: folder trees are read nearest first, and folders are found by name');
})();
