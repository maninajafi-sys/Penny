// SessionStart(compact): re-inject the checkpoint so nothing important is lost.
const { readStdin, stateDir, fs, path } = require('./lib');
const input = readStdin();
const file = path.join(stateDir(input.cwd), 'state.md');
if (!fs.existsSync(file)) process.exit(0);
const body = fs.readFileSync(file, 'utf8').slice(0, 6000);
process.stdout.write(JSON.stringify({
  hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: `[penny] Checkpoint restored after compaction:\n${body}` },
}));
