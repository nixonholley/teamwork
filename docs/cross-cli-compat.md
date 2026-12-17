# Cross-CLI compatibility — design

Status: design, awaiting review (not yet implemented). Context: the plugin is
today an OpenCode/Kilo plugin distributed from the GitHub repo
(`github:nixonholley/teamwork`), no npm publish.

## Goal

One shared source of truth (`skills/` + agent definitions) that installs cleanly
into every common agentic CLI, so a user sees the same teamwork experience no
matter the client.

## Non-goals

- No npm publish (install stays from the GitHub repo).
- No rewrite of OpenCode/Kilo behavior — they keep working through the existing
  TS plugin entrypoints.
- No pretend-compatibility theater: where a CLI cannot express the full
  lifecycle (e.g. no subagent/permissions model), the adapter degrades honestly
  (skills + `AGENTS.md`/`GEMINI.md` instructions) instead of faking enforcement.

## Target CLIs (scope: all common ones)

| CLI | Skills | Agents | Commands | Install/entry shape |
|---|---|---|---|---|
| OpenCode | TS plugin registers skills + agents + `/tw` | plugin-native | plugin-native | `opencode plugin add github:nixonholley/teamwork` (existing) |
| Kilo Code | plugin entrypoint (`./src/kilo.ts`) + config | plugin-native, no nested-orchestrator deny | `/tw` template | `kilo plugin` via GitHub + `.kilo/plugin/*.ts` |
| Claude Code | `.claude/skills/<name>/SKILL.md` + plugin manifest | plugin manifest (subagents) | `/<cmd>` from skills/commands | `claude plugin add github:...` or manual copy |
| Codex | `AGENTS.md` + skills (plugin marketplace) | custom agents as TOML (`.codex/agents/*.toml`) | none as commands; `AGENTS.md` instructions | `codex plugin marketplace add` or manual copy |
| Gemini CLI | `@import`ed markdown + GEMINI.md | none (instructions only) | custom commands via `@import` | copy `GEMINI.md` + skills |
| Cursor | `.cursor/rules/*.md` (rules) | none | none | copy rules + skill markdown |

Verify exact paths/keys per current docs at implementation time — formats drift
(see Risks).

## Source of truth

- `skills/*/SKILL.md` (frontmatter `name`/`description` + body) stays the single
  authoritative content. All adapters read it; no per-client copies of skill
  text.
- Agent definitions (teamwork-worker, repo-orchestrator system prompts) move
  into the skill set / a shared markdown block rather than living only in
  `src/shared.ts`, so non-plugin CLIs can read them. `src/shared.ts` remains the
  OpenCode/Kilo loader of that shared content.
- `/tw` command: the lifecycle state snapshot. In plugin CLIs it stays a real
  command; in instruction-only CLIs it is a documented `AGENTS.md`/`GEMINI.md`
  instruction block ("if asked to show teamwork state, read
  `.teamwork/state.md`").

## Per-client strategy

### OpenCode (existing, unchanged)
- `src/index.ts` stays as-is. New shared markdown content is imported by
  `src/shared.ts` — no behavior change.

### Kilo Code (existing, unchanged)
- `src/kilo.ts` stays as-is.

### Claude Code (new)
- A `.claude/skills/` copy installer: a small Node script (or shell command in
  the README) that copies each `skills/*/SKILL.md` into
  `<project>/.claude/skills/<name>/SKILL.md`.
- Optional plugin manifest so `claude plugin add github:nixonholley/teamwork`
  works: skills + subagent definitions in plugin format.
- `/tw` → a `.claude/commands/tw.md` generated from the same state file
  instruction.
- Adapter does not reimplement the skill text; it copies it.

### Codex (new)
- `AGENTS.md` (committed to the project via installer, or global
  `~/.codex/`) carrying: the teamwork objective, the lifecycle summary, role
  routing table, and the no-subagent-deny limitation note.
- Custom agents as TOML in `.codex/agents/` (one file per role) sourced from
  the shared agent definition — `name`, `description`, `developer_instructions`
  — generated from the shared content, not hand-maintained.
- No real "command"; the `/tw` intent is a documented `AGENTS.md` behavior.
- Honest limitation: Codex has no OpenCode-style permission model, so the
  nested-orchestrator deny and exclusive commit slot are **prompt discipline**,
  not enforced. The adapter must say this in the generated `AGENTS.md`.

### Gemini CLI (new)
- `GEMINI.md` (project root, or `~/.gemini/GEMINI.md`): the instruction block —
  teamwork objective, lifecycle summary, role routing, `/tw` behavior.
- Skills copied as referenced markdown files; `GEMINI.md` imports them with
  `@path` syntax (or copies them inline).
- Honest limitation: Gemini CLI has no subagents — state this in the generated
  file.

### Cursor (new)
- `.cursor/rules/teamwork.md` (or per-role rules): the instruction block.
- Skills copied as plain markdown references.

## Install shape (GitHub, no npm publish)

- One installer per client, all backed by a single local source: a small
  `install.mjs` (zero-dependency, Node ≥20) that takes `--client <name>` and:
  1. copies `skills/*/SKILL.md` into the right per-client directory;
  2. generates the per-client instruction file (`AGENTS.md` / `GEMINI.md` /
     `.cursor/rules/teamwork.md` / `.claude/commands/tw.md` / agent TOML)
     from the shared content;
  3. prints the exact restart/reload step the user must run.
- One-line install per client in the README, all running from the GitHub repo
  (no npm):
  - Claude Code: `node install.mjs --client claude`
  - Codex: `node install.mjs --client codex`
  - Gemini CLI: `node install.mjs --client gemini`
  - Cursor: `node install.mjs --client cursor`
  - OpenCode: existing `opencode plugin add github:nixonholley/teamwork`
  - Kilo: existing `kilo plugin` flow (GitHub, no npm) — unchanged
- Local checkout stays documented for development.

## What ships where

- Added: `install.mjs`, `docs/`, `.github/` (optional CI check that every
  client's generated file parses and skills have valid frontmatter).
- Unchanged: `src/index.ts`, `src/kilo.ts`, `src/shared.ts`, `skills/`, README
  (updated install section only).
- New: a small `scripts/` or in-line step that validates every generated file
  (frontmatter parse, existence of referenced files) so CI/tests can pin it.

## Risks and open questions

- Format drift: Claude Code skills / Codex agents / Gemini CLI / Cursor rules
  change. Adapters must be re-verified against current docs each release, not
  copied from a stale example.
- Enforcement gaps: Codex/Gemini/Cursor cannot enforce the nested-orchestrator
  deny or the exclusive commit slot — adapters must degrade to prompt
  discipline and say so, never claim enforcement.
- Frontmatter portability: Claude/Codex frontmatter tolerates `name`/`description`;
  OpenCode's validator may be stricter. Keeping the shared content at
  `name` + `description` + body is the safe subset.
- The `/tw` command semantics differ per client — acceptable; the Gemini/Cursor/
  Codex instruction text is explicitly "simulated command", not a real command.
- `AGENTS.md` files are tool-scoped by client; generating a global one
  (~/.codex/) vs project-local one needs a user choice — decide at implementation
  time, default to project-local.

## Acceptance (design gate)

- This doc reviewed and accepted by the user.
- No code yet.
