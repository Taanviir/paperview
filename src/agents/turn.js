// What an agent starts when it takes a message ("start") and when it's done ("stop"), with its name.
// It tells the Paperview that's open, which folder it works in and nothing of what was said.
const { option, connect } = require('./link.js');
const { toPaperview } = require('./paths.js');

const [, , turn, name] = process.argv;
setTimeout(() => process.exit(), 5000);
(async () => {
  let input = '';
  for await (const part of process.stdin) input += part;
  const { session_id: session, cwd } = JSON.parse(input);
  const socket = await connect();
  const dir = option('cwd') || process.env.CLAUDE_PROJECT_DIR || cwd;
  socket.write(JSON.stringify({ turn, session, dir: toPaperview(dir, { distro: option('distro'), cwd: dir }), client: { name } }) + '\n');
  socket.on('data', () => process.exit()).on('close', () => process.exit());
})().catch(() => process.exit());  // closed or switched off, Paperview misses nothing it needs
