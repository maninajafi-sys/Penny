// Local usage accounting from Claude Code transcripts (~/.claude/projects/**/*.jsonl).
// Plan limits aren't exposed locally, so we measure "weighted units" (~ relative cost)
// and compare them with budgets you set, or with your own peak 5h window (auto-calibration).
const fs = require('fs'), path = require('path'), os = require('os');

const ROOT = path.join(os.homedir(), '.claude', 'projects');
const HOME_DIR = path.join(os.homedir(), '.claude', 'penny');
const CACHE = path.join(HOME_DIR, 'usage-cache.json');
const WEEK = 7 * 24 * 3600e3, FIVE_H = 5 * 3600e3;

// Relative price weight per model family.
function weight(model = '') {
  if (/opus/.test(model)) return 5;
  if (/haiku/.test(model)) return 1;
  return 3; // sonnet / others
}
function units(u, model) {
  return weight(model) * ((u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) * 1.25
    + (u.cache_read_input_tokens || 0) * 0.1 + (u.output_tokens || 0) * 5);
}

function walk(dir, out = []) {
  let items = []; try { items = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const d of items) {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) walk(p, out); else if (d.name.endsWith('.jsonl')) out.push(p);
  }
  return out;
}

// Returns rows: [timestampMs, model, units, outputTokens]. Cached per file by mtime/size.
function loadEntries() {
  fs.mkdirSync(HOME_DIR, { recursive: true });
  let cache = {}; try { cache = JSON.parse(fs.readFileSync(CACHE, 'utf8')); } catch {}
  const now = Date.now(), next = {}, entries = [];
  for (const f of walk(ROOT)) {
    let st; try { st = fs.statSync(f); } catch { continue; }
    if (now - st.mtimeMs > WEEK) continue;
    const c = cache[f];
    let rows;
    if (c && c.m === st.mtimeMs && c.s === st.size) rows = c.r;
    else {
      rows = [];
      for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
        if (!line.includes('"usage"')) continue;
        let e; try { e = JSON.parse(line); } catch { continue; }
        const u = e.message && e.message.usage;
        if (e.type !== 'assistant' || !u || !e.timestamp) continue;
        rows.push([Date.parse(e.timestamp), e.message.model || '', Math.round(units(u, e.message.model)), u.output_tokens || 0]);
      }
    }
    next[f] = { m: st.mtimeMs, s: st.size, r: rows };
    for (const r of rows) if (now - r[0] <= WEEK) entries.push(r);
  }
  try { fs.writeFileSync(CACHE, JSON.stringify(next)); } catch {}
  return entries.sort((a, b) => a[0] - b[0]);
}

function summary() {
  const now = Date.now(), e = loadEntries();
  const sum = (ms) => e.filter(r => now - r[0] <= ms).reduce((a, r) => a + r[2], 0);
  let peak5 = 0;
  for (let i = 0, j = 0, acc = 0; i < e.length; i++) {
    acc += e[i][2];
    while (e[i][0] - e[j][0] > FIVE_H) acc -= e[j++][2];
    peak5 = Math.max(peak5, acc);
  }
  const b5env = Number(process.env.PENNY_5H_BUDGET) || 0;
  const bw = Number(process.env.PENNY_WEEK_BUDGET) || 0;
  const u5 = sum(FIVE_H), uw = sum(WEEK);
  // Uncalibrated: compare with 120% of your own busiest 5h window this week.
  const b5 = b5env || Math.max(peak5 * 1.2, 1);
  return { u5, uw, b5, bw, peak5, calibrated: !!b5env, r5: u5 / b5, rw: bw ? uw / bw : 0, entries: e };
}

function logEvent(o) {
  try {
    fs.mkdirSync(HOME_DIR, { recursive: true });
    fs.appendFileSync(path.join(HOME_DIR, 'events.jsonl'), JSON.stringify({ t: Date.now(), ...o }) + '\n');
  } catch {}
}

module.exports = { summary, weight, logEvent, HOME_DIR, FIVE_H, WEEK };
