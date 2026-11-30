// UserPromptSubmit: measure context, inject tiered guidance into Claude's context.
const { readStdin, currentContextTokens, stateDir, config, fs, path } = require('./lib');

const input = readStdin();
const cfg = config();
const tokens = currentContextTokens(input.transcript_path);
if (tokens == null) process.exit(0);

const ratio = tokens / cfg.window;
const pct = Math.round(ratio * 100);
const dir = stateDir(input.cwd);
const flag = path.join(dir, `.level-${input.session_id || 'x'}`);
const last = fs.existsSync(flag) ? fs.readFileSync(flag, 'utf8') : '';

let level = '';
if (ratio >= cfg.critical) level = 'critical';
else if (ratio >= cfg.strong) level = 'strong';
else if (ratio >= cfg.warn) level = 'warn';

// Only speak when crossing into a new level (critical: every prompt). Silence costs 0 tokens.
if (!level || (level === last && level !== 'critical')) process.exit(0);
fs.writeFileSync(flag, level);

const stateFile = path.join(dir, 'state.md').split(path.sep).join('/');
const msgs = {
  warn: `[penny] Context ~${pct}% (${tokens} tokens). Apply lean mode from the penny skill. If the current sub-task is finished, suggest the user run /compact.`,
  strong: `[penny] Context ~${pct}%. Before answering: write a checkpoint to ${stateFile} (goal, decisions, files touched, next steps, open questions; max 40 lines). Then, at the end of your reply, give the user a ready-to-paste command: /compact <focus line derived from the checkpoint>.`,
  critical: `[penny] Context ~${pct}% — CRITICAL. Update ${stateFile} now, keep this reply short, and tell the user to run /compact <focus> immediately (or /clear if the next task is unrelated). The checkpoint is re-injected automatically after compaction.`,
};

process.stdout.write(JSON.stringify({
  hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: msgs[level] },
}));
