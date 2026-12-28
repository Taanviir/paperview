// Writes a file so that it's never left in pieces, whatever stops it halfway: a full disk, a lost
// connection or a power cut. test/safe-write.test.js checks it.
const { randomUUID } = require('crypto');
const fs = require('fs/promises');
const path = require('path');

async function over(file, bytes) {
  for (let at = 0; at < bytes.length;) at += (await file.write(bytes, at, bytes.length - at, at)).bytesWritten;
  await file.truncate(bytes.length);
  await file.sync();
}

async function writeWhole(p, data) {
  const bytes = Buffer.isBuffer(data) ? data : Buffer.from(data);
  const to = await fs.realpath(p).catch(() => p), there = await fs.stat(to).catch(() => null);
  if (there && !there.isFile()) return fs.writeFile(to, bytes);
  // All of it goes beside the file first. Where that fails, nothing has happened to the file.
  const aside = path.join(path.dirname(to), `.${randomUUID().slice(0, 8)}.paperview`);
  let whole = true;
  try {
    const file = await fs.open(aside, 'wx', there ? there.mode & 0o777 : undefined);
    try { await over(file, bytes); } finally { await file.close(); }
    if (!there) return await fs.rename(aside, to);
  } catch (e) {
    await fs.rm(aside, { force: true });
    // A folder may take no new files while the file itself can be changed.
    if (!there || !['EACCES', 'EPERM', 'EROFS'].includes(e.code)) throw e;
    whole = false;
  }
  try {
    // In place, which keeps the file's permissions and any link to it.
    const file = await fs.open(to, 'r+');
    try {
      const was = await file.readFile();
      try { await over(file, bytes); } catch (e) {
        const back = await over(file, was).then(() => true, () => false);
        if (back || !whole) throw e;
        whole = false;
        throw new Error(`${path.basename(to)} was only partly written. All of it is in ${aside}`, { cause: e });
      }
    } finally {
      await file.close();
    }
  } catch (e) {
    if (whole) await fs.rm(aside, { force: true });
    throw e;
  }
  if (whole) await fs.rm(aside, { force: true });
}

module.exports = { writeWhole };
