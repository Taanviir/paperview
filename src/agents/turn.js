// What an agent starts right before and after it edits files itself, with its name. It tells the Paperview that's
// open which files, and nothing of what goes into them.
const { option, connect } = require('./link.js');
const { toPaperview } = require('./paths.js');

const [, , when, name] = process.argv;
// The files of an edit, by what the agents call them. Codex edits by a patch, which names them.
function filesOf(input) {
  if (typeof input === 'string') return [...input.matchAll(/^\*\*\* (?:(?:Add|Update|Delete) File|Move to): (.+?)\r?$/gm)].map((m) => m[1]);
  const named = [input?.file_path, input?.notebook_path, input?.path].filter((p) => typeof p === 'string');
  return named.length ? named : Object.values(input || {}).filter((v) => typeof v === 'string').flatMap(filesOf);
}

if (require.main === module) {
  setTimeout(() => process.exit(), 5000);
  (async () => {
    if (when !== 'before' && when !== 'after') process.exit();
    let input = '';
    for await (const part of process.stdin) input += part;
    const { tool_input: edit, cwd } = JSON.parse(input), place = { distro: option('distro'), cwd };
    const files = [...new Set(filesOf(edit))].map((p) => toPaperview(p, place));
    if (!files.length) process.exit();
    const socket = await connect();
    socket.write(JSON.stringify({ edit: when, files, client: { name } }) + '\n');
    socket.on('data', () => process.exit()).on('close', () => process.exit());
  })().catch(() => process.exit());  // closed or switched off, Paperview misses nothing it needs
}

module.exports = { filesOf };
