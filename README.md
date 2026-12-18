<div align="center">

# 🤝 teamwork

**Multi-repo, multi-role AI software delivery — orchestrated by OpenCode, gated by you.**

![version](https://img.shields.io/badge/version-0.14.3-blue?style=flat-square)
![license](https://img.shields.io/badge/license-MIT-green?style=flat-square)
![skills](https://img.shields.io/badge/skills-20-purple?style=flat-square)
![agents](https://img.shields.io/badge/agents-2-orange?style=flat-square)

</div>

---

`teamwork` is an [OpenCode](https://opencode.ai) plugin that installs the **teamwork** skill set — a coordinated, stage-gated SDLC where one agent orchestrates a team of role-based agents, with every stage boundary paused for your explicit approval.

**It is primarily an OpenCode plugin.** Support for the other common agentic CLIs (Kilo Code, Claude Code, Codex, Gemini CLI, Cursor) is provided on a best-effort basis — see [Install](#-install) for each client's path.

Single-repo projects run a flat flow — the main agent ("the coordinator") spawns workers directly. Multi-repo projects run a two-tier flow — a top-level coordinator spawns **one `repo-orchestrator` per repo**, and each repo orchestrator spawns workers inside its own repo.

Every functional requirement is written in EARS syntax (Ubiquitous / Event-driven / State-driven / Optional / Unwanted behavior) with a stable ID (e.g. `REQ-001`), and acceptance criteria, tests, and evidence trace back to those IDs through the lifecycle.

## ✨ What it registers

| What | Detail |
|---|---|
| **Skills** | `teamwork` + `overnight` + 10 role skills + utility skills |
| **Agent** | `teamwork-worker` — subagent, default worker when no worker agent is configured |
| **Agent** | `repo-orchestrator` — subagent, spawns workers in exactly one repo (nested-orchestrator spawn denied) |
| **Command** | `/tw` — one dispatching command: `status` (default), `resume`, `trace <REQ-ID>`, `history` |

## 🧾 `/tw` command suite

One `/tw` command dispatches four read-only subcommands over `.teamwork/state.md` and Git. It never writes state.

| Subcommand | Behavior |
|---|---|
| `/tw status` (default) | One-screen dashboard: objective/baseline, repositories, requirements, blockers, evidence verification, gates, next approval; multi-repo schedule from the shared planner |
| `/tw resume` | Read-only reconciliation against live `git status`/`diff`/`log` (excludes `.teamwork/`); flags stale/invalidated approvals and baseline drift; stops on missing/unreadable state; never writes a snapshot |
| `/tw trace <REQ-ID>` | Walks requirement → acceptance criteria (requirements doc, falling back to the packaged copy) → tests citing the ID → evidence → gate records; reports `test missing` / `evidence missing` / `gate not recorded` / `acceptance coverage gap` / `unverified evidence` gaps; unknown IDs error |
| `/tw history` | Chronological gate records with baseline revisions and invalidation reasons; never invents records or dates |

The recorded `validation.status`/`validation.issues` in evidence records are **recomputed at report time**; the report must never present a stale recorded status as verified — and an override record never flips a blocked gate to pass.

The requirements document is resolved from the project (`docs/feature-suite-requirements.md`) first, and falls back to the copy shipped inside the package (`docs/feature-suite-requirements.md`) for installed consumers — so `/tw trace` works in projects that do not carry the doc. The packaged copy is a **plugin seed**: it documents the expected REQ-001..REQ-007 scope for this feature suite, but consumer-specific requirements and tests remain the consumer's responsibility — the package does not ship or claim them, and installed live-client behavior is unverified (only temp-dir smoke tests run).

Evidence validation (command layer): each handoff is checked for command, exit code, result, approximate time, commits (verified against live git), and uncommitted work, then reported as `gate: PASS — evidence verified`, `gate: BLOCKED — <issues>`, or `gate: FLAGGED — <issues>`. It is **not** an OpenCode runtime gate veto — no flag bypasses it, and any coordinator override requires explicit user approval with a recorded who/when/why. Non-OpenCode clients (Claude, Codex, Gemini, Cursor, Kilo) receive prompt-only guidance; the installer cannot enforce evidence validation. The OpenCode plugin load path and the `prompt.text` argument shape remain unverified — if subcommand arguments do not flow, the command falls back to `status`.

The multi-repo dependency planner is a shared library (`src/planner.mjs`) invoked by the coordinator, not a `/tw` subcommand — no `/tw plan` is registered.

## 🧭 How it works

### Stage gate flow

```mermaid
flowchart LR
    A[Intake] --> P[Planning] --> R[Requirements] --> D[Design] --> DEV[Development] --> T[Testing] --> M[Maintenance]
    P -.->|gate| U[⏸ You approve or redirect]
    R -.->|gate| U
    D -.->|gate| U
    DEV -.->|gate| U
    T -.->|gate| U
```

Every stage ends at a gate: completed deliverables + checks with evidence, unresolved issues, and the proposed next stage — then silence and your approval. No gate → no stage transition.

### Single-repo project

```mermaid
flowchart LR
    U((You)) --> CO[Coordinator<br/>main agent]
    CO -->|1 brief| W1[Worker<br/>role]
    CO -->|1 brief| W2[Worker<br/>role]
    CO -->|1 brief| W3[Worker<br/>role]
    W1 -.->|report + evidence| CO
    W2 -.->|report + evidence| CO
    W3 -.->|report + evidence| CO
    CO -->|stage gate| U
```

### Multi-repo project (two-tier)

```mermaid
flowchart TB
    U((You)) --> CO[Coordinator<br/>top-level orchestrator]

    CO --> RO1[repo-orchestrator 1]
    CO --> RO2[repo-orchestrator 2]

    RO1 --> W1[Worker<br/>role]
    RO1 --> W2[Worker<br/>role]
    RO2 --> W3[Worker<br/>role]

    W1 -.->|report| RO1
    W2 -.->|report| RO1
    W3 -.->|report| RO2
    RO1 -.->|compact outcome + evidence| CO
    RO2 -.->|compact outcome + evidence| CO

    CO -->|project gate| U
```

The coordinator owns the whole picture — `.teamwork/state.md`, the stage gates, the endgame, approvals. Repo orchestrators own one repo each: file ownership, commits, and worker spawning. Workers never spawn agents and never write state.

### state.md shape

One file at the primary root; repo orchestrators and workers never write it.

```markdown
# Teamwork state

## Endgame
## Repositories
## Gate records
## Objective and baseline
## Current stage
## Approvals and decisions
## Assignments and ownership
## Next handoff
```

## 🧩 Teamwork skills

The teamwork skill set is the full coordinated delivery flow — the coordinator plus the role workers it spawns. Every role is invoked via its own subagent with a self-contained brief; the overnight skill switches the flow to requirements/design-only gates.

- 🤝 `teamwork` — orchestrate a software project with a coordinator and role agents through the SDLC, with user approval at every stage. Entry point for coordinated team delivery.
- 🌙 `overnight` — run the teamwork SDLC with user input only at requirements and design — everything after design runs ungated. For unattended delivery of a well-scoped feature.

---

### Teamwork Roles

- 🎯 `teamwork-product-owner` — define software outcomes, priorities, and acceptance criteria — product scope and acceptance review.
- 📋 `teamwork-project-manager` — plan software delivery sequence, dependencies, feasibility, and progress.
- 👥 `teamwork-team-lead` — coordinate technical integration and review software changes — integration plans, technical reviews, release readiness.
- 💻 `teamwork-software-developer` — implement and verify scoped software changes — coding assignments with accepted requirements and design.
- 🧪 `teamwork-tester` — verify software behavior and produce reproducible defect reports — functional, exploratory, integration, and acceptance testing.
- 🎨 `teamwork-ui-designer` — design software interface appearance and component states — visual specifications and interface review.
- 🧭 `teamwork-ux-designer` — design software user journeys, interaction flows, and usability criteria.
- 📊 `teamwork-business-analyst` — translate software business needs into testable requirements and rules.
- 🏗️ `teamwork-software-architect` — design or review software architecture, contracts, and technical tradeoffs.
- ✅ `teamwork-qa-engineer` — build and assess automated software verification and regression quality — test infrastructure, CI checks, regression evidence.

### Configuration

- ⚙️ `teamwork-config` — configure teamwork: override the plugin-registered worker and repo-orchestrator agent defaults (model, steps, permissions) in OpenCode config — no plugin source edits.

## 🛠️ Utility skills

Standalone skills that work in any repository:

- 📝 `readme` — standardize or regenerate a repo's `README.md` into the house format, grounded in the real contents.
- 🤖 `pr-description` — draft a concise, evidence-based PR description from the current branch's commits and diff.
- 🔖 `versioning` — follow semver on every completed change; update the files carrying the version and commit the bump as its own `chore: bump version to X.Y.Z`.
- 🌿 `conventional-branch` — name branches following the Conventional Branch 1.1.0 spec.
- 🧾 `conventional-commit` — write commit messages following the Conventional Commits 1.0.0 spec.
- 🐍 `python-project-setup` — bootstrap a new Python project (uv init, `src/`/`tests/`/`docs/`/`docker/`, gitignored `.env`, pydantic-settings `main.py` entrypoint). Optional Vite + React + TypeScript frontend.
- 🦀 `rust-project-setup` — the same for Rust (cargo init, figment + validator `src/main.rs` entrypoint). Optional Vite + React + TypeScript frontend.

## 🚀 Install

**OpenCode** (one command — clones the repo and adds it to your global config):

```bash
opencode plugin add github:nixonholley/teamwork
```

Then restart your client (or run `/reload`).

## 🤖 Install (per CLI)

The shared skill set (`skills/`) and agent definitions also install into the other common agentic CLIs — no npm publish; install from the GitHub repo:

```bash
git clone https://github.com/nixonholley/teamwork.git
cd teamwork
```

Then, from your project directory:

| Client | One-line install |
|---|---|
| Claude Code | `node install.mjs --client claude` — skills + `/tw` command; restart / `/reload` |
| Codex | `node install.mjs --client codex` — AGENTS.md + `.codex/agents/*.toml`; restart Codex |
| Gemini CLI | `node install.mjs --client gemini` — GEMINI.md; run `/memory refresh` |
| Cursor | `node install.mjs --client cursor` — `.cursor/rules/teamwork.md` + skills; restart Cursor |
| Kilo Code | `node install.mjs --client kilo` — `.kilo/plugin/teamwork.ts` forwarding to your clone; restart Kilo Code |

Kilo has no typed skills field in its config schema, so skills are added loosely via `config.skills.paths`. The nested-orchestrator deny permission is not expressible in Kilo's agent config and is enforced by prompt discipline instead. Not yet verified live inside Kilo.

Each installer generates the client's entry point from the shared content — skills by copy (per client), or a forwarding plugin for Kilo Code. OpenCode keeps the plugin-based install above; all other clients install via the installer.

## 📦 Project structure

```
├── src/
│   ├── index.ts     # OpenCode entrypoint — registers skills, agents, /tw command
│   ├── kilo.ts      # Kilo Code entrypoint (same skills/agents, config-hook shapes)
│   ├── shared-content.mjs   # skill reading + agent/command definitions (plain-JS — shared by the TS plugin and install.mjs)
│   └── shared.ts    # re-export shim for shared-content.mjs
├── skills/          # 20 skills — teamwork + overnight + 10 roles + 7 utility + 1 config
│   └── teamwork/
│       └── references/   # lifecycle, handoffs, worker-contract, commits, checklist
├── package.json
└── LICENSE
```

To extend the skill set, add a directory under `skills/` (e.g. `skills/readme/`) and the plugin picks it up automatically; edit `skills/teamwork/` and `skills/teamwork-*/` to change existing skills.

## 🚧 Status

Active development — version `0.14.3`.

---

<div align="center">
Built for coordinated, reviewable software work — one repository or many.
</div>
