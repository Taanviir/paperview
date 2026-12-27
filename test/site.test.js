// The site's own script, on a page made of stand-ins.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const drawn = [], on = {}, made = {};
const element = () => ({ style: { setProperty() {} }, classList: { add() {} }, attributes: {}, setAttribute(k, v) { this.attributes[k] = v; }, addEventListener() {} });
const ink = new Proxy({}, { get: (o, k) => o[k] ?? ((...args) => drawn.push([k, ...args])) });
const pad = made.pad = { ...element(), getContext: () => ink, getBoundingClientRect: () => ({ left: 10, top: 20, width: 300, height: 150 }), setPointerCapture() {} };
const lists = { '[role=tab]': [element(), element(), element()], '#shot img': [element(), element(), element()], '.download': [] };
const document = { getElementById: (id) => (made[id] ??= element()), querySelectorAll: (s) => lists[s], addEventListener: (type, f) => (on[type] = f), activeElement: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'site', 'site.js'), 'utf8'), { document, devicePixelRatio: 1, innerWidth: 1000, addEventListener() {} });

// → goes to the next file, and Shift+→ is left to the browser, which selects text with it.
const chosen = () => lists['[role=tab]'].findIndex((t) => t.attributes['aria-selected']);
const press = (keys) => { let taken = false; on.keydown({ key: 'ArrowRight', ...keys, preventDefault: () => (taken = true) }); return taken; };
assert.deepStrictEqual([press({}), chosen()], [true, 1]);
assert.deepStrictEqual([press({ shiftKey: true }), chosen()], [false, 1]);

// A click on the pad leaves a dot, as on an i. The right button leaves nothing.
drawn.length = 0;
pad.onpointerdown({ button: 2, clientX: 60, clientY: 70 });
assert.deepStrictEqual([drawn.length, made.clear.hidden], [0, true]);
pad.onpointerdown({ button: 0, clientX: 60, clientY: 70 });
pad.onpointerup();
assert.deepStrictEqual(drawn.map(([what]) => what), ['beginPath', 'arc', 'fill']);
assert.deepStrictEqual(drawn[1].slice(1, 3), [50, 50]);
assert.strictEqual(made.clear.hidden, false);

console.log('ok: the site leaves Shift+arrow alone, and its pad takes a dot');
