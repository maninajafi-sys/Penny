// UserPromptSubmit: size the request, read usage pressure, recommend model + effort.
// Hooks cannot switch the session model themselves, so the router:
//   1) shows the user a one-line recommendation (systemMessage) with the exact command,
//   2) tells Claude to send sub-tasks to cheaper subagents (Agent tool `model` param).
const fs = require('fs');
const { readStdin } = require('./lib');
const { summary, logEvent } = require('./usage');

const input = readStdin();
const prompt = String(input.prompt || '');
if (!prompt.trim() || prompt.trim().startsWith('/')) process.exit(0);

// ---- 1. Size the request ----------------------------------------------------
const BIG = new RegExp([
  'architect', 'design', 'refactor', 'migrat', 'rewrite', 'from scratch', 'end.to.end',
  'whole (project|codebase|repo)', 'security (review|audit)', 'performance', 'optimi[sz]e',
  'debug', 'race condition', 'deadlock', 'investigate', 'implement', 'build (a|an|the)',
  'معماری', 'طراحی', 'ریفکتور', 'بازنویسی', 'مهاجرت', 'کل پروژه', 'امنیت', 'بهینه',
  'دیباگ', 'بررسی کامل', 'از صفر', 'پیاده.?سازی',
].join('|'), 'i');
const SMALL = new RegExp([
  'typo', 'rename', 'format', 'explain', 'what is', 'what does', 'how do i', 'translate',
  'add a comment', 'lint', 'one.liner', 'quick', 'simple', 'bump',
  'غلط تایپی', 'تغییر نام', 'توضیح بده', 'یعنی چی', 'ترجمه', 'ساده', 'سریع', 'کوچیک',
].join('|'), 'i');

const files = (prompt.match(/[\w./\\-]+\.(cs|ts|tsx|js|py|go|java|sql|json|md|razor|html|css|scss)\b/gi) || []).length;
const lines = prompt.split('\n').length;

let score = 0;
if (BIG.test(prompt)) score += 2;
if (SMALL.test(prompt)) score -= 2;
score += Math.min(files, 6) * 0.5;
if (prompt.length > 1500 || lines > 30) score += 1.5;
else if (prompt.length < 120) score -= 1;
if (/```|stack ?trace|exception|error:/i.test(prompt)) score += 0.5;

const TIERS = [
  { name: 'small', model: 'haiku', effort: 'low' },
  { name: 'medium', model: 'sonnet', effort: 'medium' },
  { name: 'large', model: 'opus', effort: 'high' },
];
let tier = score >= 2 ? 2 : score <= -1 ? 0 : 1;

// ---- 2. Usage pressure (5h + weekly) ----------------------------------------
let s; try { s = summary(); } catch { s = { r5: 0, rw: 0, calibrated: false }; }
const pressure = Math.max(s.r5, s.rw);
let reason = '';
if (pressure >= 0.9) { tier = 0; reason = `usage at ${Math.round(pressure * 100)}% of budget`; }
else if (pressure >= 0.7) { tier = Math.max(0, tier - 1); reason = `usage at ${Math.round(pressure * 100)}% of budget`; }
const rec = TIERS[tier];

// ---- 3. Current model --------------------------------------------------------
let current = '';
try {
  const t = fs.readFileSync(input.transcript_path, 'utf8').trim().split('\n');
  for (let i = t.length - 1; i >= 0 && !current; i--) {
    try { const e = JSON.parse(t[i]); if (e.type === 'assistant' && e.message && e.message.model) current = e.message.model; } catch {}
  }
} catch {}
const cur = /opus/.test(current) ? 'opus' : /haiku/.test(current) ? 'haiku' : /sonnet/.test(current) ? 'sonnet' : '';
const rank = { haiku: 0, sonnet: 1, opus: 2 };

const overkill = cur && rank[cur] > tier;
const underpowered = cur && rank[cur] < tier;
logEvent({ ev: 'route', tier: rec.name, cur, pressure: +pressure.toFixed(2), suggested: overkill || underpowered });

const ctx = [
  `[penny router] Request size: ${rec.name}. Usage pressure: ${Math.round(pressure * 100)}%${s.calibrated ? '' : ' (estimated)'}.`,
  'Route delegated sub-tasks via the Agent tool model param: search/read/summarize -> haiku; routine edits -> sonnet; opus only for hard reasoning.',
];
if (pressure >= 0.7) ctx.push('Usage is high: be terse, skip speculative exploration, batch tool calls, prefer haiku subagents.');

const out = { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: ctx.join('\n') } };
if (overkill || underpowered) {
  out.systemMessage = `Penny: looks like a ${rec.name} task${reason ? `, ${reason}` : ''}. Suggested: /model ${rec.model} + effort ${rec.effort}`
    + (underpowered ? ' (current model may struggle with this)' : ' (saves usage)');
}
process.stdout.write(JSON.stringify(out));
