// The way to the Paperview that's open, for what an agent starts. That runs in Paperview's own
// exe, as plain Node.
const fs = require('fs');
const net = require('net');
const path = require('path');

const option = (name) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : ''; };
const LINK = process.env.PAPERVIEW_LINK || path.join(process.env.APPDATA || '', 'Paperview', 'agents', 'link.json');

// Resolves with a socket that takes a JSON message on each line. Rejects if Paperview is closed,
// or takes no agents.
function connect() {
  return new Promise((resolve, reject) => {
    const { pipe, key, pid } = JSON.parse(fs.readFileSync(LINK, 'utf8'));
    process.kill(pid, 0);  // throws if that Paperview is gone: after a crash, another program could have the name
    const socket = net.connect(pipe);
    socket.on('error', reject);
    socket.on('connect', () => { socket.write(JSON.stringify({ key }) + '\n'); resolve(socket); });
  });
}

module.exports = { option, connect };
