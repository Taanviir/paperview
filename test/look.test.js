// Quick look's window, as the program that notices Space in File Explorer drives it.
const assert = require('assert');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const readline = require('readline');

process.env.PAPERVIEW_LOOK = 'alone';
const { electron, windows, ask } = require('./electron.js');
const { setupLook } = require('../src/look/main.js');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-look-'));
process.chdir(dir);  // outside Windows, the pipe's name is a file's
electron.app.userData = dir;
const until = async (done, what) => { for (let i = 0; !done(); i++) { assert(i < 200, what); await new Promise((r) => setTimeout(r, 5)); } };

(async () => {
  let prepared = 0;
  setupLook({ prepare: () => prepared++, background: () => '#fff', isOpen: () => true, pressed: () => true });
  const connect = async () => {
    await ask('look-switch', null, true);
    const link = path.join(dir, 'quick-look', 'look.json');
    await until(() => fs.existsSync(link) && fs.readFileSync(link, 'utf8'), 'the pipe');
    const program = net.connect('\\\\.\\pipe\\' + fs.readFileSync(link, 'utf8')), heard = [];
    readline.createInterface({ input: program }).on('line', (line) => heard.push(line));
    return { heard, say: (...what) => program.write(what.join('\t') + '\n') };
  };
  const files = ['a.txt', 'b.txt'].map((name) => path.join(dir, name));
  for (const f of files) fs.writeFileSync(f, 'text');
  const shows = (n, p) => until(() => windows[n]?.webContents.sent.at(-1)?.[1] === p, `${p} in window ${n + 1}`);

  // Closed by the program, which knows. Told so, it would take the next file to be the one that closed.
  const one = await connect();
  one.say('show', files[0]);
  await shows(0, files[0]);
  one.say('hide');
  one.say('show', files[1]);
  await shows(0, files[1]);
  await new Promise((r) => setTimeout(r, 30));
  assert.strictEqual(one.heard.length, 1);
  await ask('look-hide', windows[0].webContents);
  await until(() => one.heard.length > 1, 'word that the user closed it');
  assert.deepStrictEqual(one.heard, [String(process.pid), 'closed']);

  // Switched off and on again. Electron takes what a session needs once.
  await ask('look-switch', null, false);
  const two = await connect();
  two.say('show', files[0]);
  await shows(1, files[0]);
  assert.strictEqual(prepared, 1);

  process.chdir(os.tmpdir());
  fs.rmSync(dir, { recursive: true });
  console.log('ok: quick look opens again after its window went, and says only what the program doesn\'t know');
  process.exit();  // it stays for ten minutes
})();
