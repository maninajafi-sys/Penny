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
```Local development: `claude --plugin-dir ./penny`
Requires Node.js 18+.

## Config (env vars, e.g. in settings.json "env")
| Var | Default |
|---|---|
| PENNY_WINDOW | 200000 (1000000 for 1M models) |
| PENNY_WARN / STRONG / CRITICAL | 0.5 / 0.7 / 0.85 |
| PENNY_5H_BUDGET / WEEK_BUDGET | auto / off |
| PENNY_MAX_READ_KB | 256 |

Data: `~/.claude/penny/` (usage cache, events). Per project: `.claude/penny/state.md` (add to `.gitignore`).

## What Penny runs, reads and writes (privacy)
Penny is plain, readable Node.js. It makes **no network requests** and sends no data anywhere.

- **Runs:** `node` on its own scripts in `scripts/`, from Claude Code hooks (UserPromptSubmit, PreToolUse for Bash/Read, PreCompact, SessionStart). Nothing is installed or downloaded.
- **Reads (locally only):**
  - Claude Code session transcripts in `~/.claude/projects/**/*.jsonl` (token usage numbers, model names, and the names of files/commands Claude used) to estimate context size, 5h/weekly usage and project tips.
  - `~/.claude.json` and the project's `.mcp.json` / `.claude/settings.json` (only to count MCP servers and check deny rules), `CLAUDE.md` sizes, and file names in the project (to count code files).
  - The size of a file before Claude reads it (guard).
- **Writes (locally only):**
  - `~/.claude/penny/` — usage cache, event log, advisor state.
  - `<project>/.claude/penny/state.md` — the checkpoint Claude writes before compaction.
- **Blocks:** some Bash/Read calls that would flood the context, with a suggested alternative. Bypass with `# ts-ok`.

Delete `~/.claude/penny/` at any time to remove all stored data.
