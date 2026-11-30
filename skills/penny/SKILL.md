---
name: penny
description: Reduce token usage and keep long Claude Code sessions healthy. Use when the context is getting large, when a [penny] hook message appears, before or after /compact, when the user asks to save tokens/cost, says "context is full", "compact", "کانتکست پر شده", "مصرف توکن", or when starting a big exploration that would read many files.
---

# Penny

Goal: same result, fewer tokens. Three levers: **send less in**, **keep less around**, **say less out**.

## 1. Reacting to `[penny]` messages (from hooks)

| Level | Action |
|---|---|
| warn (~50%) | Switch to lean mode (section 3). If a sub-task just finished, suggest `/compact`. |
| strong (~70%) | Write checkpoint (section 2), then end the reply with a ready-to-paste `/compact <focus>`. |
| critical (~85%) | Update checkpoint, keep the reply short, ask the user to compact now (or `/clear` if the next task is unrelated). |

You cannot run `/compact` yourself — always hand the user the exact command.

**Good compact moments** (suggest even below thresholds): a feature/bugfix is done and verified; a long exploration ended with a conclusion; switching topic; after a large log/file dump that is no longer needed.
**Bad moments:** mid-debugging with unresolved errors in view; mid multi-file edit.

Focus line formula: `/compact keep: <goal>; <key decisions>; files: <paths>; next: <step>`

## 2. Checkpoint file

Path: `.claude/penny/state.md` (auto-restored after compaction). Max 40 lines:

```
# Goal
# Constraints / user preferences
# Decisions (one line each + why)
# Files touched
# Current status / errors (verbatim, short)
# Next steps
# Open questions
```
Overwrite, don't append. Update it at natural milestones, not every turn.

## 3. Lean mode rules (always good, mandatory after warn)

**Input (biggest win):**
- Grep/Glob before Read. Read with `offset`/`limit` when you know the region.
- Never re-read a file you already have in context unless it changed.
- Pipe noisy commands: `| tail -50`, `| head`, `--quiet`, `-q`, `--no-progress`, `2>&1 | grep -E "error|fail"`.
- Builds/tests: show only failures (`dotnet test --logger "console;verbosity=minimal"`, `pytest -q`, `npm test -- --silent`).
- Wide searches / reading many files → delegate to a subagent (Explore) so only the conclusion enters context. Prefer a cheaper model for read-only subagents.
- Don't dump JSON/lockfiles/minified/generated files; query them (`jq`, `grep`).

**Output:**
- No restating the plan, no recap of what the user just said, no echoing code you didn't change.
- Edits: use Edit with minimal unique `old_string`, not full-file Write.
- Answer length matches question size.

**Session hygiene (tell the user when relevant):**
- Unrelated new task → `/clear` beats `/compact`.
- Large CLAUDE.md / many MCP servers cost tokens every turn → offer an audit (section 4).

## 4. Model & effort routing

The router hook tags each prompt with a size (small / medium / large) and a usage pressure %
(5-hour and weekly, measured from local transcripts). Hooks cannot switch the session model, so:

- **Sub-tasks you delegate** (Agent tool): always set `model` by job, not by habit.
  search / read / summarize / grep-and-report → `haiku`; routine edits, tests, boilerplate → `sonnet`;
  architecture, tricky debugging, security reasoning → `opus`.
- **Session model**: when the user sees a `penny:` suggestion, or asks "which model should I use?",
  answer with one line: `/model <haiku|sonnet|opus>` + effort `<low|medium|high>` and a short reason.

| Request | Model | Effort |
|---|---|---|
| Explain, rename, typo, small single-file fix, question | haiku | low |
| Normal feature / bugfix across a few files, tests | sonnet | medium |
| Architecture, big refactor, migration, hard bug, security | opus | high |

Usage pressure overrides: ≥70% → one tier down; ≥90% → haiku + low, and warn the user that quality may drop
for hard tasks (offer to defer them until the 5h window resets).
If the current model is weaker than the task needs, say so — a failed cheap attempt costs more than one good one.

## 5. Stack profiles

Detect the stack from the repo root and load the matching file once per session:
`profiles/dotnet.md` (*.csproj, *.sln, *.slnx), `profiles/node.md` (package.json), `profiles/python.md`
(pyproject.toml, requirements.txt). They list quiet build/test commands and paths never to read.

## 6. Guard

A PreToolUse hook blocks context-flooding calls (huge Read without limit, unpiped noisy builds, full logs,
unbounded git log/diff, recursive listings) and returns a cheaper alternative. Follow the suggestion.
Only if the full output is truly needed, append `# ts-ok` to the Bash command.

## 7. Report

"token report" / "where did my tokens go?" → run `node "${CLAUDE_PLUGIN_ROOT}/scripts/report.js"` and
summarize in ≤8 lines: 5h & weekly %, model mix, blocked calls, top recommendation.
If budgets are uncalibrated, explain: set `PENNY_5H_BUDGET` (and `PENNY_WEEK_BUDGET`) in
settings.json `env` to the units shown when the user last hit a limit.

## 8. Smart advisor

At session start (once a day per project, max 2 tips, a tip repeats at most every 14 days) the advisor reads
this project's past sessions and setup and suggests the highest-impact change: install/run graphify for big,
often-explored codebases; /init when there's no CLAUDE.md; summarize files re-read across sessions; slim a
large CLAUDE.md; deny generated folders; disable unused MCP servers; turn repeated commands into a slash
command; tune CLAUDE_AUTOCOMPACT_PCT_OVERRIDE; reduce opus share.

When the user asks "how can I save tokens in this project?" or "advise", run
`node "${CLAUDE_PLUGIN_ROOT}/scripts/advisor.js" --all "<project dir>"` and present the top items with the
exact steps. Never install or change settings without the user's OK.

## 9. Audit command (when user asks "why so many tokens?")

1. Measure CLAUDE.md files (global + project) — flag anything > ~2k tokens (chars/4), suggest moving rarely needed parts into skills/reference files loaded on demand.
2. List enabled MCP servers/plugins; suggest disabling ones unused in this project.
3. Check for huge files commonly read (logs, generated code) and suggest `.claudeignore`-style patterns / permissions deny for reads.
4. Report top 3 savings with rough token estimates. Be concrete, no fluff.
