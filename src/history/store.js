// Earlier versions of files, for as long as history is on. A file is kept as it was each time
// it's found changed, and its latest version always. test/history.test.js checks it.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { MAX_FILE, isDocument, sameTime, putBack } = require('../documents.js');

const DAY = 24 * 60 * 60 * 1000, GB = 1024 ** 3;

// dir: its folder, which is there while it's on. In it, blobs holds each content once, by its
// hash, and index.json says which files had it: path -> [{ time, seen, size, blob }], the latest last.
// time: when it was saved. seen: when it was found, which is also what it goes by here.
// An index that's damaged is set aside with what it was about, in a folder of its own beside this one.
function keepHistory(dir, { now = Date.now, most = 2 * GB } = {}) {
  const damaged = dir + '-damaged', indexPath = path.join(dir, 'index.json'), blobPath = (blob) => path.join(dir, 'blobs', blob);
  let files = null, timer = null, last = 0;
  const load = () => (files = new Map(Object.entries(JSON.parse(fs.readFileSync(indexPath, 'utf8')))));
  try { load(); } catch {}  // start() finds out why

  function flush() {
    clearTimeout(timer);
    timer = null;
    if (!files) return;
    fs.writeFileSync(indexPath + '.part', JSON.stringify(Object.fromEntries(files)));
    fs.renameSync(indexPath + '.part', indexPath);
  }
  const save = () => (timer ||= setTimeout(flush, 1000));

  // One thing at a time, so that nothing is tidied away while it's being added.
  let line = Promise.resolve();
  const inLine = (work) => { const done = line.then(work); line = done.catch(() => {}); return done; };

  const start = () => inLine(() => {
    if (files) return;
    // Only without an index is there nothing to lose by starting a new one.
    try { return void load(); } catch (e) {
      if (e.code && e.code !== 'ENOENT') throw new Error('The earlier versions can\'t be read just now. Try again in a moment.');
      if (!e.code) {
        fs.rmSync(damaged, { recursive: true, force: true });
        fs.renameSync(dir, damaged);
      }
    }
    fs.mkdirSync(path.join(dir, 'blobs'), { recursive: true });
    files = new Map();
    flush();
  });
  const stop = () => inLine(async () => {
    clearTimeout(timer);
    timer = files = null;
    for (const d of [dir, damaged]) await fs.promises.rm(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  });

  async function add(p, bytes, time) {
    const all = files.get(p) || [], blob = crypto.createHash('sha256').update(bytes).digest('hex');
    if (all.at(-1)?.blob === blob) { all.at(-1).time = time; return save(); }
    if (!fs.existsSync(blobPath(blob))) {
      await fs.promises.writeFile(blobPath(blob) + '.part', bytes);
      await fs.promises.rename(blobPath(blob) + '.part', blobPath(blob));
    }
    last = Math.max(now(), last + 1);  // no two the same
    files.set(p, [...all, { time, seen: last, size: bytes.length, blob }]);
    save();
  }
  // Keeps the file as it is now, if it isn't yet. onlyIf(size): asked first about a file not known yet.
  // True if this version is kept.
  const note = (p, onlyIf = () => true) => inLine(async () => {
    if (!files || !isDocument(p)) return false;
    const st = await fs.promises.stat(p).catch(() => null), latest = files.get(p)?.at(-1);
    if (!st?.isFile() || st.size > MAX_FILE) return false;
    if (latest && sameTime(latest.time, st.mtimeMs) && latest.size === st.size) return true;
    if (!latest && !onlyIf(st.size)) return false;
    const bytes = await fs.promises.readFile(p).catch(() => null);
    if (!bytes) return false;
    await add(p, bytes, st.mtimeMs);
    return true;
  });
  // A version known some other way: as it was before an agent changed it.
  const noteAs = (p, bytes, time) => inLine(() => files && isDocument(p) && bytes.length <= MAX_FILE && add(p, bytes, time));

  // The versions other than the one there is now, the latest first: [{ id, time }].
  async function versions(p) {
    await note(p);
    const all = files?.get(p) || [], current = fs.existsSync(p) ? all.at(-1)?.blob : null;
    return all.filter((v) => v.blob !== current).reverse().map((v) => ({ id: v.seen, time: v.time }));
  }
  function contentOf(p, id) {
    const v = files?.get(p)?.find((x) => x.seen === id);
    if (!v) throw new Error('That version is no longer there.');
    return fs.promises.readFile(blobPath(v.blob));
  }
  // What's there now is kept first, or nothing happens.
  async function restore(p, id) {
    const bytes = await contentOf(p, id);
    if (fs.existsSync(p) && !(await note(p))) throw new Error(`"${path.basename(p)}" couldn't be kept as it is now, so nothing was changed.`);
    await putBack(p, bytes);
    await note(p);
  }

  // A file, or everything in a folder, has another path now.
  const moved = (from, to) => inLine(() => {
    for (const [p, all] of [...files || []]) {
      if (p !== from && !p.startsWith(from + path.sep)) continue;
      files.delete(p);
      const now = to + p.slice(from.length);
      // A file that was there before, and is gone, had versions of its own.
      files.set(now, [...(files.get(now) || []), ...all].sort((a, b) => a.seen - b.seen));
      save();
    }
  });
  const forget = (p) => { inLine(() => files?.delete(p) && save()); return tidy(); };

  const sizeOf = () => { const each = new Map([...files.values()].flat().map((v) => [v.blob, v.size])); return [...each.values()].reduce((a, b) => a + b, 0); };
  // Everything for a day after it was replaced, then the last of each day, for a month. Past the limit, what was
  // replaced longest ago goes first, and the latest versions last.
  const tidy = () => inLine(async () => {
    if (!files) return;
    for (const [p, all] of files) {
      const kept = all.filter((v, i) => {
        if (i === all.length - 1) return true;
        const age = now() - all[i + 1].seen, day = (x) => new Date(x.time).toDateString();
        return age < DAY || (age < 30 * DAY && day(v) !== day(all[i + 1]));
      });
      if (kept.length !== all.length) files.set(p, kept);
    }
    let size = sizeOf();
    if (size > most) {
      const uses = new Map();
      for (const { blob } of [...files.values()].flat()) uses.set(blob, (uses.get(blob) || 0) + 1);
      const old = [...files].flatMap(([p, all]) => all.map((v, i) => ({ p, v, latest: i === all.length - 1, at: all[i + 1]?.seen ?? v.seen })));
      old.sort((a, b) => a.latest - b.latest || a.at - b.at);
      for (const { p, v } of old) {
        if (size <= most) break;
        const rest = files.get(p).filter((x) => x !== v);
        rest.length ? files.set(p, rest) : files.delete(p);
        uses.set(v.blob, uses.get(v.blob) - 1);
        if (!uses.get(v.blob)) size -= v.size;
      }
    }
    flush();
    const used = new Set([...files.values()].flat().map((v) => v.blob));
    for (const name of await fs.promises.readdir(path.join(dir, 'blobs'))) if (!used.has(name)) await fs.promises.rm(blobPath(name), { force: true });
  });

  return { isOn: () => Boolean(files), start, stop, note, noteAs, versions, contentOf, restore, moved, forget, tidy, flush, size: () => (files ? sizeOf() : 0), most };
}

module.exports = { keepHistory };
