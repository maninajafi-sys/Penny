// PreCompact: guide the summarizer to keep what matters and drop noise; reset level flags.
const { readStdin, stateDir, fs, path } = require('./lib');
const input = readStdin();
require('./usage').logEvent({ ev: 'compact', trigger: input.trigger || '' });
const dir = stateDir(input.cwd);
for (const f of fs.readdirSync(dir)) if (f.startsWith('.level-')) fs.unlinkSync(path.join(dir, f));

const guide = [
  'Summarize for continuation, not for history:',
  '- KEEP: user goal and constraints, decisions with one-line reasons, exact file paths and symbols changed, failing test names/errors (verbatim, short), next steps.',
  '- DROP: full file contents, tool output bodies, superseded attempts, chit-chat, anything already in the checkpoint file.',
  '- Target under 1500 tokens.',
].join('\n');
// stdout of PreCompact is appended as custom compact instructions
process.stdout.write(guide);
