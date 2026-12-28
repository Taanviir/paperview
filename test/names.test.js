// The page's scripts share one set of names. Two functions with the same name don't fail:
// the later one quietly takes the other's place, which once broke adding text.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const dir = path.join(__dirname, '..', 'src', 'renderer');
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([\w-]+\.js)"/g)].map((m) => m[1]);
assert(scripts.length > 20, 'the page\'s scripts were found');

const seen = new Map();
for (const file of scripts) {
  const code = fs.readFileSync(path.join(dir, file), 'utf8');
  for (const [, name] of code.matchAll(/^(?:async )?(?:function\*? ?|const |let |class )(\w+)/gm)) {
    assert(!seen.has(name), `${name} is in both ${seen.get(name)} and ${file}`);
    seen.set(name, file);
  }
}
// All of them at once, as the page has them: any other name used twice can't be read.
new vm.Script(scripts.map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n'));
console.log(`ok - ${seen.size} names in the page's scripts, none used twice`);

// A button taken out of the page, but not out of a script, stops the rest of that script.
const ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
for (const file of scripts) for (const [, id] of fs.readFileSync(path.join(dir, file), 'utf8').matchAll(/\$\('([\w-]+)'\)/g)) assert(ids.has(id), `${file} asks for #${id}, which isn't in the page`);
console.log('ok - what the scripts ask the page for is there');

// A script that can't be read stops the app at its start, with an error window.
const src = path.join(__dirname, '..', 'src');
const all = fs.readdirSync(src, { recursive: true }).filter((f) => f.endsWith('.js') && !/codemirror|worker\.js$/.test(f));
for (const f of all) new vm.Script(fs.readFileSync(path.join(src, f), 'utf8'), { filename: f });
console.log(`ok - ${all.length} scripts can be read`);

// With :has() on something as large as the page, the browser looks through all of it again at
// each change: laying out 120 slides took three times as long.
assert.doesNotMatch(fs.readFileSync(path.join(dir, 'style.css'), 'utf8'), /:has\(/, 'style.css has no :has()');
