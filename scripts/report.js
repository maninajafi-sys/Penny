// Usage & savings report. Run: node report.js   (or ask Claude: "token report")
const fs = require('fs'), path = require('path');
const { summary, HOME_DIR, WEEK } = require('./usage');

const s = summary();
const fmt = (n) => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(0) + 'k' : String(Math.round(n));
const bar = (r) => '#'.repeat(Math.min(20, Math.round(r * 20))).padEnd(20, '.');

console.log('== penny report (last 7 days) ==\n');
console.log(`5h window : ${fmt(s.u5)} units  [${bar(s.r5)}] ${Math.round(s.r5 * 100)}% of ${s.calibrated ? 'budget' : 'est. budget (120% of your peak)'}`);
console.log(`Week      : ${fmt(s.uw)} units${s.bw ? `  [${bar(s.rw)}] ${Math.round(s.rw * 100)}% of budget` : ''}`);
console.log(`Peak 5h   : ${fmt(s.peak5)} units  -> tip: set PENNY_5H_BUDGET to the value where you usually hit your limit\n`);

// By day and model
const byDay = {}, byModel = {};
for (const [t, m, u] of s.entries) {
  const d = new Date(t).toISOString().slice(0, 10);
  const fam = /opus/.test(m) ? 'opus' : /haiku/.test(m) ? 'haiku' : /sonnet/.test(m) ? 'sonnet' : (m || 'other');
  byDay[d] = (byDay[d] || 0) + u;
  byModel[fam] = (byModel[fam] || 0) + u;
}
const maxDay = Math.max(1, ...Object.values(byDay));
console.log('By day:');
for (const d of Object.keys(byDay).sort()) console.log(`  ${d}  ${bar(byDay[d] / maxDay)} ${fmt(byDay[d])}`);
const total = Object.values(byModel).reduce((a, b) => a + b, 0) || 1;
console.log('\nBy model:');
for (const [m, u] of Object.entries(byModel).sort((a, b) => b[1] - a[1])) console.log(`  ${m.padEnd(8)} ${Math.round(u / total * 100)}%  ${fmt(u)}`);

// Savings from penny events
let ev = [];
try { ev = fs.readFileSync(path.join(HOME_DIR, 'events.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(e => Date.now() - e.t <= WEEK); } catch {}
const guards = ev.filter(e => e.ev === 'guard');
const saved = guards.reduce((a, e) => a + (e.est || 0), 0);
const routes = ev.filter(e => e.ev === 'route');
const sugg = routes.filter(e => e.suggested).length;
const compacts = ev.filter(e => e.ev === 'compact').length;
console.log('\npenny activity:');
console.log(`  Blocked noisy calls : ${guards.length} (~${fmt(saved)} tokens kept out of context)`);
console.log(`  Model suggestions   : ${sugg} of ${routes.length} prompts`);
console.log(`  Compactions         : ${compacts}`);
const opusShare = (byModel.opus || 0) / total;
if (opusShare > 0.7) console.log(`\nTip: ${Math.round(opusShare * 100)}% of usage is opus. Moving small tasks to sonnet/haiku is the biggest lever.`);
