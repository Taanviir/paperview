// The log of what went wrong stays small and never fails itself, and a page that keeps
// stopping isn't started for ever.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Log, Restarts } = require('../src/problems.js');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'paperview-log-'));
try {
  const file = path.join(dir, 'logs', 'problems.log');
  const log = new Log(file);
  assert.equal(log.exists(), false);
  log.add('In the page', new Error('It broke'));
  assert.match(fs.readFileSync(file, 'utf8'), /^\d{4}-.*Z In the page\nError: It broke\n\s+at /);
  log.add('Odd', undefined);
  for (let i = 0; i < 500; i++) log.add('Again', 'x'.repeat(9000));
  assert(fs.statSync(file).size < 300 * 1024, 'it stays small');
  const said = fs.readFileSync(file, 'utf8');
  assert.equal(said.match(/x+/)[0].length, 4000, 'one entry is cut');
  log.add('Once more', 'y');
  assert.equal(fs.readFileSync(file, 'utf8'), said, 'and one run stops adding');
  assert.deepEqual(fs.readdirSync(path.dirname(file)).sort(), ['problems (older).log', 'problems.log']);
  new Log(path.join(file, 'not a folder', 'a.log')).add('Nowhere to write', 'fine');

  let now = 0;
  const r = new Restarts(() => now);
  assert.deepEqual([r.next(), r.next(), r.next(), r.next()], ['same', 'without file', 'ask', 'ask']);
  now = 61000;
  assert.equal(r.next(), 'same', 'a minute later it is a new problem');
  r.next();
  r.forget();
  assert.equal(r.next(), 'same');
  console.log('ok - what goes wrong is logged, and a page that keeps stopping is left alone');
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
