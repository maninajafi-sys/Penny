// Shared helpers for penny hooks. No dependencies.
const fs = require('fs');
const path = require('path');

function readStdin() {
  try { return JSON.parse(fs.readFileSync(0, 'utf8') || '{}'); } catch { return {}; }
}

// Context size = input tokens of the most recent assistant turn (incl. cache).
function currentContextTokens(transcriptPath) {
  if (!transcriptPath || !fs.existsSync(transcriptPath)) return null;
  const lines = fs.readFileSync(transcriptPath, 'utf8').trim().split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    let e; try { e = JSON.parse(lines[i]); } catch { continue; }
    const u = e && e.message && e.message.usage;
    if (u && e.type === 'assistant' && !e.isSidechain) {
      return (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
    }
  }
  return null;
}

function stateDir(cwd) {
  const d = path.join(cwd || process.cwd(), '.claude', 'penny');
  fs.mkdirSync(d, { recursive: true });
  return d;
}

function config() {
  const n = (k, d) => Number(process.env[k]) || d;
  return {
    window: n('PENNY_WINDOW', 200000),   // set 1000000 for 1M-context models
    warn: n('PENNY_WARN', 0.5),
    strong: n('PENNY_STRONG', 0.7),
    critical: n('PENNY_CRITICAL', 0.85),
  };
}

module.exports = { readStdin, currentContextTokens, stateDir, config, fs, path };
