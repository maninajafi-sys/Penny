// Smart advisor: looks at THIS project's history and setup and suggests the few changes
// that would save the most tokens (e.g. install graphify, add CLAUDE.md, slim it, deny
// generated folders, turn repeated commands into a slash command, tune autocompact).
//
// SessionStart(startup): runs at most once per day per project, shows max 2 tips.
// Manual: `node advisor.js --all [projectDir]` prints every finding (used by the skill).
const fs = require('fs'), path = require('path'), os = require('os');
const { readStdin } = require('./lib');
const { HOME_DIR, logEvent, summary } = require('./usage');

const manual = process.argv.includes('--all');
const input = manual ? {} : readStdin();
const cwd = (manual && process.argv.find((a, i) => i > 1 && !a.startsWith('--'))) || input.cwd || process.cwd();
const home = os.homedir();
const DAY = 24 * 3600e3;

// ---- cooldown (hook mode) ----------------------------------------------------
const seenFile = path.join(HOME_DIR, 'advisor-seen.json');
let seen = {}; try { seen = JSON.parse(fs.readFileSync(seenFile, 'utf8')); } catch {}
const pkey = cwd.toLowerCase();
const pseen = seen[pkey] || { last: 0, tips: {} };
if (!manual && Date.now() - pseen.last < DAY) process.exit(0);

// ---- helpers -----------------------------------------------------------------
const exists = (p) => { try { fs.accessSync(p); return true; } catch { return false; } };
const size = (p) => { try { return fs.statSync(p).size; } catch { return 0; } };
const readJson = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };

const SKIP = new Set(['node_modules', '.git', 'bin', 'obj', 'dist', 'build', '.next', '.venv', 'venv', '__pycache__', 'graphify-out', 'packages', '.vs', '.idea', 'target', 'coverage']);
const GENERATED = ['node_modules', 'bin', 'obj', 'dist', 'build', '.next', '.venv', 'coverage', 'target'];
const CODE = /\.(cs|ts|tsx|js|jsx|py|go|java|kt|rs|cpp|c|h|sql|razor|vue|svelte|php|rb|swift)$/i;
function countCode(dir, depth = 0, acc = { files: 0, langs: {} }) {
  if (depth > 8 || acc.files > 5000) return acc;
  let items = []; try { items = fs.readdirSync(dir, { withFileTypes: true }); } catch { return acc; }
  for (const d of items) {
    if (d.isDirectory()) { if (!SKIP.has(d.name) && !d.name.startsWith('.')) countCode(path.join(dir, d.name), depth + 1, acc); }
    else if (CODE.test(d.name)) { acc.files++; const ext = path.extname(d.name).toLowerCase(); acc.langs[ext] = (acc.langs[ext] || 0) + 1; }
  }
  return acc;
}

// ---- gather signals ----------------------------------------------------------
const projDir = path.join(home, '.claude', 'projects', cwd.replace(/[^a-zA-Z0-9]/g, '-'));
let sessions = [];
try { sessions = fs.readdirSync(projDir).filter(f => f.endsWith('.jsonl')).map(f => path.join(projDir, f)); } catch {}
sessions.sort((a, b) => size(b) - size(a));

const reads = {}, cmds = {};
let compactions = 0, maxCtx = 0;
for (const f of sessions.slice(0, 40)) {
  const fileReads = new Set(), fileCmds = new Set();
  let text = ''; try { text = fs.readFileSync(f, 'utf8'); } catch { continue; }
  for (const line of text.split('\n')) {
    if (line.includes('"compact_boundary"') || line.includes('"isCompactSummary":true')) compactions++;
    if (!line.includes('"tool_use"') && !line.includes('"usage"')) continue;
    let e; try { e = JSON.parse(line); } catch { continue; }
    const u = e.message && e.message.usage;
    if (u) maxCtx = Math.max(maxCtx, (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0));
    const content = e.message && Array.isArray(e.message.content) ? e.message.content : [];
    for (const c of content) {
      if (c.type !== 'tool_use' || !c.input) continue;
      if (c.name === 'Read' && c.input.file_path) fileReads.add(path.relative(cwd, c.input.file_path) || c.input.file_path);
      if (c.name === 'Bash' && c.input.command) fileCmds.add(c.input.command.trim().split('\n')[0].slice(0, 80));
    }
  }
  for (const r of fileReads) reads[r] = (reads[r] || 0) + 1;
  for (const c of fileCmds) cmds[c] = (cmds[c] || 0) + 1;
}

const code = countCode(cwd);
const claudeMd = ['CLAUDE.md', '.claude/CLAUDE.md'].map(p => path.join(cwd, p)).find(exists);
const globalMd = path.join(home, '.claude', 'CLAUDE.md');
const mdBytes = size(claudeMd || '') + size(globalMd);
const hasGraphifySkill = exists(path.join(home, '.claude', 'skills', 'graphify')) || exists(path.join(cwd, '.claude', 'skills', 'graphify'));
const hasGraph = exists(path.join(cwd, 'graphify-out'));
const settings = readJson(path.join(cwd, '.claude', 'settings.json')) || {};
const deny = JSON.stringify((settings.permissions || {}).deny || []);
const generatedPresent = GENERATED.filter(g => exists(path.join(cwd, g)) && !deny.includes(g));
const cj = readJson(path.join(home, '.claude.json')) || {};
const projMcp = ((cj.projects || {})[cwd] || {}).mcpServers || {};
const mcpCount = Object.keys(cj.mcpServers || {}).length + Object.keys(projMcp).length + Object.keys((readJson(path.join(cwd, '.mcp.json')) || {}).mcpServers || {}).length;
const hotFiles = Object.entries(reads).filter(([, n]) => n >= 4).sort((a, b) => b[1] - a[1]).slice(0, 5);
const hotCmds = Object.entries(cmds).filter(([, n]) => n >= 5).sort((a, b) => b[1] - a[1]).slice(0, 3);
let opusShare = 0;
try { const s = summary(); const tot = s.entries.reduce((a, r) => a + r[2], 0) || 1; opusShare = s.entries.filter(r => /opus/.test(r[1])).reduce((a, r) => a + r[2], 0) / tot; } catch {}

// ---- rules: [id, impact 1-5, condition, message] -----------------------------
const n = sessions.length;
const tips = [
  ['graphify-install', 5, n >= 5 && code.files >= 150 && !hasGraphifySkill && !hasGraph,
    `This project has ${code.files} code files and ${n} past sessions, and Claude keeps re-exploring it. A knowledge graph (e.g. the graphify skill) lets Claude query structure instead of reading files: install it, then run /graphify once.`],
  ['graphify-run', 5, n >= 3 && code.files >= 150 && hasGraphifySkill && !hasGraph,
    `graphify is installed but this project has no graph yet. Run /graphify once; later sessions can query graphify-out/ instead of reading ${code.files} files.`],
  ['claude-md-missing', 4, n >= 3 && !claudeMd,
    `No CLAUDE.md after ${n} sessions, so every session rediscovers the build/test commands and layout. Run /init (then trim it to the essentials).`],
  ['hot-files', 4, hotFiles.length >= 2,
    `These files were re-read in many separate sessions: ${hotFiles.map(([f, c]) => `${f} (${c}x)`).join(', ')}. Put a 5-10 line summary of them in CLAUDE.md so Claude doesn't re-read them each time.`],
  ['claude-md-big', 3, mdBytes > 12000,
    `Your CLAUDE.md files total ~${Math.round(mdBytes / 4 / 1000)}k tokens and are sent on every turn. Move rarely needed sections into a skill or a docs file that is read on demand.`],
  ['deny-generated', 3, generatedPresent.length > 0 && n >= 2,
    `Generated folders (${generatedPresent.join(', ')}) aren't excluded. Add Read deny rules in .claude/settings.json, e.g. "Read(./${generatedPresent[0]}/**)", so Claude never pulls them into context.`],
  ['mcp-many', 3, mcpCount > 6,
    `${mcpCount} MCP servers are configured; their tool definitions cost tokens in every session. Disable the ones this project doesn't use.`],
  ['repeat-cmds', 2, hotCmds.length > 0,
    `Commands you run in almost every session: ${hotCmds.map(([c]) => '`' + c + '`').join(', ')}. Make a slash command or a short skill for them, or allowlist them, to cut back-and-forth.`],
  ['autocompact', 2, maxCtx > 150000 && compactions >= 2,
    `Sessions here regularly grow past ${Math.round(maxCtx / 1000)}k tokens. Set CLAUDE_AUTOCOMPACT_PCT_OVERRIDE=75 so compaction happens before quality drops; penny keeps your checkpoint across it.`],
  ['opus-heavy', 2, opusShare > 0.85 && n >= 5,
    `${Math.round(opusShare * 100)}% of your usage this week was opus. Use sonnet as the default (/model sonnet) and switch to opus only for hard problems; the router will tell you when.`],
].filter(t => t[2]).sort((a, b) => b[1] - a[1]);

if (manual) {
  console.log(`penny advisor for ${cwd}`);
  console.log(`signals: sessions=${n}, codeFiles=${code.files}, CLAUDE.md=${claudeMd ? 'yes' : 'no'} (${Math.round(mdBytes / 1024)}KB), graphify=${hasGraphifySkill ? 'installed' : 'no'}/${hasGraph ? 'graph' : 'no graph'}, mcp=${mcpCount}, maxCtx=${maxCtx}, compactions=${compactions}`);
  if (!tips.length) console.log('No recommendations: this project is already lean.');
  tips.forEach((t, i) => console.log(`${i + 1}. [impact ${t[1]}] ${t[3]}`));
  process.exit(0);
}

// Hook mode: skip tips already shown in the last 14 days, show top 2.
const fresh = tips.filter(t => Date.now() - (pseen.tips[t[0]] || 0) > 14 * DAY).slice(0, 2);
pseen.last = Date.now();
for (const t of fresh) pseen.tips[t[0]] = Date.now();
seen[pkey] = pseen;
try { fs.mkdirSync(HOME_DIR, { recursive: true }); fs.writeFileSync(seenFile, JSON.stringify(seen)); } catch {}
if (!fresh.length) process.exit(0);
logEvent({ ev: 'advice', ids: fresh.map(t => t[0]) });

process.stdout.write(JSON.stringify({
  systemMessage: 'Penny tips:\n' + fresh.map(t => '- ' + t[3]).join('\n'),
  hookSpecificOutput: {
    hookEventName: 'SessionStart',
    additionalContext: `[penny advisor] Shown to the user this session: ${fresh.map(t => t[0]).join(', ')}. If the user asks about them or agrees, help apply them (for installs, give the exact steps; do not install anything without the user's OK). Full list: node "${path.join(__dirname, 'advisor.js').split(path.sep).join('/')}" --all`,
  },
}));
