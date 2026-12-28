// The way to the Paperview that's open, for what an agent starts. That runs in Paperview's own
// exe, as plain Node.
const fs = require('fs');
const net = require('net');
const path = require('path');
const { setTimeout: wait } = require('timers/promises');

const option = (name) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : ''; };
const LINK = process.env.PAPERVIEW_LINK || path.join(process.env.APPDATA || '', 'Paperview', 'agents', 'link.json');

const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const isOn = () => { try { return read(path.join(path.dirname(LINK), 'settings.json')).on === true; } catch { return false; } };

// Resolves with a socket that takes a JSON message on each line. Rejects with why there's none:
// agents are switched off, Paperview is closed, or it's open and doesn't answer.
function connect() {
  return new Promise((resolve, reject) => {
    const no = (why) => reject(Object.assign(new Error(why), { why }));
    if (!isOn()) return no('off');
    let link;
    try {
      link = read(LINK);
      process.kill(link.pid, 0);  // throws if that Paperview is gone: after a crash, another program could have the name
    } catch { return no('closed'); }
    const socket = net.connect(link.pipe);
    socket.on('error', () => no('stuck'));
    socket.on('connect', () => { socket.write(JSON.stringify({ key: link.key }) + '\n'); resolve(socket); });
  });
}

// The same, once start() has opened a closed Paperview.
async function startAndConnect(start, { tries = 75, pause = 200 } = {}) {
  start();
  for (let n = 1; ; n++) {
    await wait(pause);
    try { return await connect(); } catch (e) { if (n >= tries) throw e; }
  }
}

module.exports = { option, connect, startAndConnect };
