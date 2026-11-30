# Penny — your token-budget assistant for Claude Code

Spend fewer tokens without doing less work.

## Features
| | What | How |
|---|---|---|
| Context monitor | Tiered warnings at 50/70/85% context; checkpoint + ready `/compact <focus>` | `UserPromptSubmit` |
| Smart compaction | Tells the summarizer what to keep/drop | `PreCompact` |
| State restore | Re-injects the checkpoint after compaction | `SessionStart:compact` |
| Model/effort router | Sizes each request, reads 5h/weekly usage, suggests `/model X` + effort, routes subagents to cheaper models | `UserPromptSubmit` |
| Output guard | Blocks context-flooding commands/reads and suggests a quiet alternative | `PreToolUse` |
| Stack profiles | Quiet build/test commands + never-read paths for .NET, Node, Python | skill |
| Smart advisor | Reads this project's history/setup, suggests the top fixes: graphify for big codebases, /init, summarize hot files, slim CLAUDE.md, deny generated dirs, trim MCP, slash commands for repeated commands, autocompact tuning | `SessionStart:startup`, `node scripts/advisor.js --all <dir>` |
| Report | Usage by day/model, 5h/weekly %, blocked calls, compactions | `node scripts/report.js` |

## Limits (be honest with buyers)
- Claude Code hooks **cannot switch the session model or effort**. The router recommends; the user runs `/model`. Subagent routing is automatic.
- Plan limits are not exposed locally. Usage is measured from local transcripts in weighted units (≈ relative cost). Uncalibrated budget = 120% of your busiest 5h window this week; set `PENNY_5H_BUDGET` / `PENNY_WEEK_BUDGET` for accuracy.
- Request sizing is heuristic (keywords EN/FA, length, file mentions).

## Install
In Claude Code:
```
/plugin marketplace add maninajafi-sys/Penny
/plugin install penny@penny
```
Mirror (Iran): `/plugin marketplace add https://hamgit.ir/mani.najafi/penny.git`
Local development: `claude --plugin-dir ./penny`
Requires Node.js 18+.

## Config (env vars, e.g. in settings.json "env")
| Var | Default |
|---|---|
| PENNY_WINDOW | 200000 (1000000 for 1M models) |
| PENNY_WARN / STRONG / CRITICAL | 0.5 / 0.7 / 0.85 |
| PENNY_5H_BUDGET / WEEK_BUDGET | auto / off |
| PENNY_MAX_READ_KB | 256 |

Data: `~/.claude/penny/` (usage cache, events). Per project: `.claude/penny/state.md` (add to `.gitignore`).
