// PreToolUse (Bash|Read): block calls that would flood the context and suggest a cheaper form.
// Bypass: append "# ts-ok" to a Bash command, or pass offset/limit to Read.
const fs = require('fs'), path = require('path');
const { readStdin } = require('./lib');
const { logEvent } = require('./usage');

const input = readStdin();
const tool = input.tool_name, ti = input.tool_input || {};
const MAX_READ_KB = Number(process.env.PENNY_MAX_READ_KB) || 256;

function deny(reason, kind, estTokens) {
  logEvent({ ev: 'guard', kind, est: estTokens || 5000 });
  process.stdout.write(JSON.stringify({ hookSpecificOutput: {
    hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: `[penny] ${reason}`,
  } }));
  process.exit(0);
}

if (tool === 'Read' && ti.file_path && !ti.limit && !ti.offset) {
  try {
    const kb = fs.statSync(ti.file_path).size / 1024;
    if (kb > MAX_READ_KB && !/\.(png|jpe?g|gif|webp|pdf|ipynb)$/i.test(ti.file_path))
      deny(`${path.basename(ti.file_path)} is ${Math.round(kb)} KB (~${Math.round(kb * 256)} tokens). Grep for what you need, or Read with offset/limit.`, 'big-read', Math.round(kb * 256));
  } catch {}
}

if (tool === 'Bash' && ti.command && !/#\s*ts-ok/.test(ti.command)) {
  const c = ti.command;
  const piped = /\|\s*(head|tail|grep|rg|wc|jq|select-string|select-object|less|more)\b/i.test(c) || /[^2]>\s*\S/.test(c);
  const rules = [
    [/\b(npm|pnpm|yarn)\s+(install|i|ci|add)\b(?!.*(--silent|--quiet|--loglevel))/, 'Add --silent (or --loglevel=error).'],
    [/\bdotnet\s+(build|test|restore|publish)\b(?!.*(-v\s*[qm]|--verbosity\s+(q|m)|-clp|--logger))/, 'Use -v q -clp:ErrorsOnly (build) or --logger "console;verbosity=minimal" (test).'],
    [/\bpytest\b(?!.*\s-q)/, 'Use pytest -q --tb=short.'],
    [/\b(cat|type|Get-Content)\s+\S*\.(log|lock|csv|min\.js|map)\b/i, 'Use tail/head/grep instead of dumping the file.'],
    [/\bgit\s+log\b(?!.*(-n\s*\d|--oneline|\s-\d+|--max-count))/, 'Use git log --oneline -20.'],
    [/\bgit\s+diff\b(?!.*(--stat|--name-only|--\s+\S))/, 'Start with git diff --stat, then diff specific files.'],
    [/\b(ls\s+-\w*R|tree\b|Get-ChildItem\b.*-Recurse)/i, 'Use Glob, or limit depth and pipe to head.'],
    [/\bfind\s+[\/.~]\S*(?!.*(-maxdepth|-name|-path))/, 'Add -maxdepth / -name, or use Glob.'],
    [/\b(docker|kubectl)\s+logs\b(?!.*--tail)/, 'Add --tail 100.'],
  ];
  if (!piped) for (const [re, tip] of rules)
    if (re.test(c)) deny(`This command may flood the context. ${tip} Append "# ts-ok" if the full output is really needed.`, 'noisy-bash');
}
process.exit(0);
