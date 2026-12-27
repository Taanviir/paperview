// What changed while an agent worked. When it takes a message, the documents in its folder are
// copied; when it's done, they're compared with those copies. Changes the user hasn't looked at
// add up from one message to the next. test/turns.test.js checks it.
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const { MAX_FILE, isDocument, sameTime, each, documentsIn, withoutIgnored, putBack } = require('../documents.js');
const { within } = require('../access.js');

const MAX_ALL = 500 * 1024 * 1024, MAX_TURNS = 10;

const hashOf = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');

// store: a folder of its own for the copies, emptied here.
function keepTurns(store) {
  const turns = new Map();  // session -> { dir, before, seen }, the latest last. before: a promise of path -> { time, copy }
  const shown = new Set();  // the changes given out, until they're let go
  let ready = fs.rm(store, { recursive: true, force: true }).then(() => fs.mkdir(store, { recursive: true }));

  const nameOf = (p, time) => path.join(store, hashOf(`${p}\0${Math.round(time)}`));
  // Copies a file as it was at that time. null if it changed since, or there's no room for it.
  async function copyOf(p, time, room) {
    const to = nameOf(p, time);
    try {
      const { size, mtimeMs } = await fs.stat(p);
      if (!sameTime(mtimeMs, time) || size > MAX_FILE || (room.left -= size) < 0) return null;
      if (await fs.stat(to).catch(() => null)) return to;
      const part = `${to}.${crypto.randomUUID()}`;
      await fs.copyFile(p, part);
      if (!sameTime((await fs.stat(p)).mtimeMs, time)) { await fs.rm(part); return null; }
      await fs.rename(part, to);
      return to;
    } catch { return null; }
  }
  async function snapshot(dir) {
    await ready;
    const times = await documentsIn(dir);
    if (!times) return null;
    const before = new Map([...times].map(([p, time]) => [p, { time, copy: null }])), room = { left: MAX_ALL };
    // The ones worked on last are the likeliest to change.
    await each([...before].sort((a, b) => b[1].time - a[1].time), async ([p, was]) => { was.copy = await copyOf(p, was.time, room); });
    return before;
  }
  async function tidy() {
    const names = await fs.readdir(store);  // first, so that nothing made meanwhile is among them
    const maps = [...await Promise.all([...turns.values()].map((t) => t.before)), ...[...shown].flatMap((s) => [s.before, s.other])];
    const used = new Set(maps.flatMap((m) => (m ? [...m.values()].map((w) => w.copy) : [])));
    for (const name of names) if (!name.includes('.') && !used.has(path.join(store, name))) await fs.rm(path.join(store, name), { force: true });
  }

  async function start(session, dir) {
    const last = turns.get(session);
    if (last && !last.seen && last.dir === dir && await last.before) return;
    turns.delete(session);
    const turn = { dir, seen: false, before: snapshot(dir).catch(() => null) };
    turns.set(session, turn);
    if (turns.size > MAX_TURNS) turns.delete(turns.keys().next().value);
    await turn.before;
    await tidy().catch(() => {});
  }

  // { turn, before, other, files: [{ path, kind, stuck, undone }] }, or null if that can't be said. stuck: there's
  // no copy to go back to.
  async function stop(session) {
    const turn = turns.get(session), before = await turn?.before, now = before && await documentsIn(turn.dir);
    // Without its folder, as when a drive is away, everything in it would count as deleted.
    if (!now || !(await fs.readdir(turn.dir).catch(() => null))) return null;
    let files = [];
    await each([...now], async ([p, time]) => {
      const was = before.get(p);
      if (!was) return files.push({ path: p, kind: 'new' });
      if (sameTime(was.time, time)) return;
      const [a, b] = was.copy ? await Promise.all([was.copy, p].map((f) => fs.readFile(f).catch(() => null))) : [];
      if (!a || !b?.equals(a)) files.push({ path: p, kind: 'edited' });
    });
    // Nor is one deleted that's in a folder that can't be read just now.
    await each([...before.keys()].filter((p) => !now.has(p)), async (p) => {
      if (await fs.lstat(p).then(() => false, (e) => ['ENOENT', 'ENOTDIR'].includes(e.code))) files.push({ path: p, kind: 'deleted' });
    });
    files = await withoutIgnored(files);
    if (!files.length) { turn.seen = true; return { turn, files }; }
    const order = ['edited', 'new', 'deleted'];
    files.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || (a.path < b.path ? -1 : 1));
    for (const f of files) if (f.kind !== 'new' && !before.get(f.path).copy) f.stuck = true;
    const changes = { turn, before, files, other: new Map(files.map((f) => [f.path, { copy: before.get(f.path)?.copy || null }])) };
    // As the agent left them, to tell what's changed after.
    changes.left = new Map();
    await each(files, async ({ path: p }) => changes.left.set(p, await fs.readFile(p).then(hashOf, () => null)));
    shown.add(changes);
    return changes;
  }

  // Puts a file back as it was, or, the next time, as the agent left it. What's there now is
  // kept for that, and for history. If someone changed it since, the user is asked. remove(path): takes a file away, and says
  // false if the user would rather not. ask(options): whether the user agrees.
  async function swap(changes, p, { remove, ask, noteAs }) {
    const file = changes.files.find((f) => f.path === p);
    if (!file || file.stuck) throw new Error(`There's no copy of "${path.basename(p)}" from before.`);
    const { copy } = changes.other.get(p), bytes = copy && await fs.readFile(copy);
    const now = await fs.readFile(p).catch((e) => { if (e.code === 'ENOENT') return null; throw e; });
    const is = now ? hashOf(now) : null;
    if (is !== changes.left.get(p) && !(await ask({ buttons: ['Replace it', 'Cancel'], message: `"${path.basename(p)}" has changed since.`, detail: 'Going on replaces those changes too. While this list is open, the same button brings them back.' }))) {
      throw new Error(`"${path.basename(p)}" was left as it is.`);
    }
    if (await fs.readFile(p).then(hashOf, () => null) !== is) throw new Error(`"${path.basename(p)}" was saved just now. Look at it, then try again.`);
    // With a dot in its name, it isn't tidied away before it's known here.
    const kept = now && path.join(store, crypto.randomUUID());
    if (now) {
      await fs.writeFile(kept + '.part', now);
      noteAs(p, now, Date.now());
    }
    changes.other.set(p, { copy: kept });
    try {
      if (now) await fs.rename(kept + '.part', kept);
      if (bytes) await putBack(p, bytes);
      else if (now && !(await remove(p))) throw new Error(`"${path.basename(p)}" is still there.`);
    } catch (e) {
      changes.other.set(p, { copy });
      throw e;
    }
    changes.left.set(p, bytes ? hashOf(bytes) : null);
    file.undone = !file.undone;
  }

  // The user approved these files as they are now.
  async function accept(paths) {
    for (const turn of turns.values()) {
      const before = await turn.before;
      if (!before) continue;
      for (const p of paths.filter((f) => isDocument(f) && within(f, turn.dir))) {
        const st = await fs.stat(p).catch(() => null);
        if (st) before.set(p, { time: st.mtimeMs, copy: await copyOf(p, st.mtimeMs, { left: MAX_FILE }) });
        else before.delete(p);
      }
    }
  }

  const contentBefore = (changes, p) => { const copy = changes.files.some((f) => f.path === p) && changes.before.get(p)?.copy; return copy ? fs.readFile(copy) : null; };
  function clear() {
    turns.clear();
    shown.clear();
    ready = fs.rm(store, { recursive: true, force: true }).then(() => fs.mkdir(store, { recursive: true }));
    return ready;
  }
  return { start, stop, swap, accept, contentBefore, letGo: (changes) => { shown.delete(changes); return tidy().catch(() => {}); }, clear };
}

module.exports = { keepTurns };
