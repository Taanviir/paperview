// The files agents changed, each beside a copy of what it was before: only the ones an agent edited itself or said
// it changes, since nothing in a folder tells whose a change is. test/edits.test.js checks it.
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const { MAX_FILE, putBack } = require('../documents.js');

const MAX_EDITS = 300;
const EXPECTED = 30 * 60 * 1000;  // how long a script may take to change a file it was said to

const hashOf = (bytes) => (bytes ? crypto.createHash('sha256').update(bytes).digest('hex') : null);

// store: a folder of its own for the copies, emptied here. keyOf(path): the same for each way to write it.
// noteAs(path, bytes, time): for history.
function keepEdits(store, { keyOf = (p) => p, noteAs = () => {} } = {}) {
  // key -> { path, by, was, copy, time, left, listed, expected, seen, stuck, undone }, the latest last. was and left: what's in
  // it before and after, as a hash, or null without a file. stuck: there's no copy to go back to.
  const edits = new Map();
  let last = fs.rm(store, { recursive: true, force: true }).then(() => fs.mkdir(store, { recursive: true }));
  // One after the other: an edit waits for the copy of what it changes.
  const inTurn = (work) => (last = last.catch(() => {}).then(work));

  // null if there's no file, false if it's too large or can't be read.
  async function bytesOf(p) {
    try { return (await fs.stat(p)).size > MAX_FILE ? false : await fs.readFile(p); } catch (e) { return ['ENOENT', 'ENOTDIR'].includes(e.code) ? null : false; }
  }
  const drop = async (key) => {
    const { copy } = edits.get(key);
    edits.delete(key);
    if (copy) await fs.rm(copy, { force: true });
  };
  async function keepAs(bytes) {
    const to = path.join(store, crypto.randomUUID());
    await fs.writeFile(to, bytes);
    return to;
  }

  // An agent is about to change this file. Changes add up until the user is done with them.
  // expected: it does so by a script, and nothing may tell when that's done.
  const before = (p, by, expected = false) => inTurn(async () => {
    const key = keyOf(p), had = edits.get(key);
    if (had?.listed && !had.undone) return;
    if (had) await drop(key);
    const bytes = await bytesOf(p);
    edits.set(key, { path: p, by, was: hashOf(bytes), copy: bytes ? await keepAs(bytes) : null, time: (await fs.stat(p).catch(() => null))?.mtimeMs, listed: false, expected: expected && Date.now() + EXPECTED, seen: false, stuck: bytes === false, undone: false });
    if (edits.size > MAX_EDITS) await drop(edits.keys().next().value);
  });

  async function look(key, by) {
    const e = edits.get(key), bytes = await bytesOf(e.path), left = hashOf(bytes);
    if (!e.stuck && bytes !== false && left === e.was) return by || e.listed ? drop(key) : undefined;
    if (e.listed && e.left === left) return;
    if (!e.listed && e.copy) noteAs(e.path, await fs.readFile(e.copy), e.time);
    Object.assign(e, { by: by || e.by, left, listed: true, expected: false, seen: false, undone: false });
    edits.delete(key);
    edits.set(key, e);
  }
  // It did. Without word before that, there's nothing to compare with.
  const after = (p, by) => inTurn(async () => {
    const key = keyOf(p);
    if (!edits.has(key)) edits.set(key, { path: p, by, was: null, copy: null, stuck: true, listed: false, seen: false, undone: false });
    await look(key, by);
  });
  // The ones a script was to change.
  const check = () => inTurn(async () => {
    for (const [key, e] of [...edits]) if (e.expected) await (e.expected < Date.now() ? drop(key) : look(key));
  });

  const find = (p) => { const e = edits.get(keyOf(p)); return e?.listed ? e : null; };
  const kindOf = (e) => (e.stuck ? 'edited' : e.was === null ? 'new' : e.left === null ? 'deleted' : 'edited');
  const list = () => [...edits.values()].filter((e) => e.listed && kindOf(e) !== 'deleted').map((e) => ({ path: e.path, by: e.by, kind: kindOf(e), stuck: e.stuck, undone: e.undone, seen: e.seen }));
  const contentBefore = async (p) => { const e = find(p); return e?.copy && !e.undone ? fs.readFile(e.copy) : null; };
  const seen = (p) => { const e = find(p); if (e) e.seen = true; };
  const done = (p) => inTurn(async () => { if (find(p)) await drop(keyOf(p)); });

  // Puts a file back as it was, or, the next time, as the agent left it. What's there now is kept for that, and
  // for history. If someone changed it since, the user is asked. remove(path): takes a file away, and says false if
  // the user would rather not. ask(options): whether the user agrees.
  const swap = (p, { remove, ask }) => inTurn(async () => {
    const e = find(p), name = path.basename(p);
    if (!e || e.stuck) throw new Error(`There's no copy of "${name}" from before.`);
    const now = await bytesOf(p);
    if (now === false) throw new Error(`"${name}" can't be read.`);
    if (hashOf(now) !== e.left && !(await ask({ buttons: ['Replace it', 'Cancel'], message: `"${name}" has changed since.`, detail: 'Going on replaces those changes too. The same button brings them back.' }))) {
      throw new Error(`"${name}" was left as it is.`);
    }
    if (hashOf(await bytesOf(p)) !== hashOf(now)) throw new Error(`"${name}" was saved just now. Look at it, then try again.`);
    const bytes = e.copy && await fs.readFile(e.copy), kept = now && await keepAs(now), was = e.copy;
    if (now) noteAs(p, now, Date.now());
    try {
      if (bytes) await putBack(p, bytes);
      else if (now && !(await remove(p))) throw new Error(`"${name}" is still there.`);
    } catch (err) {
      if (kept) await fs.rm(kept, { force: true });
      throw err;
    }
    if (was) await fs.rm(was, { force: true });
    Object.assign(e, { copy: kept, left: hashOf(bytes), undone: !e.undone });
  });

  const clear = () => inTurn(async () => {
    edits.clear();
    await fs.rm(store, { recursive: true, force: true });
    await fs.mkdir(store, { recursive: true });
  });
  return { before, after, check, list, contentBefore, seen, done, swap, clear };
}

module.exports = { keepEdits };
