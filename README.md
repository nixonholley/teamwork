<div align="center">

# 🤝 teamwork

**Multi-repo, multi-role AI software delivery — orchestrated by OpenCode, gated by you.**

![version](https://img.shields.io/badge/version-0.11.0-blue?style=flat-square)
![license](https://img.shields.io/badge/license-MIT-green?style=flat-square)
![skills](https://img.shields.io/badge/skills-19-purple?style=flat-square)
![agents](https://img.shields.io/badge/agents-2-orange?style=flat-square)

</div>

---

`teamwork` is an [OpenCode](https://opencode.ai) plugin that installs the **teamwork** skill set — a coordinated, stage-gated SDLC where one agent orchestrates a team of role-based agents, with every stage boundary paused for your explicit approval.

Single-repo projects run a flat flow — the main agent ("the coordinator") spawns workers directly. Multi-repo projects run a two-tier flow — a top-level coordinator spawns **one `repo-orchestrator` per repo**, and each repo orchestrator spawns workers inside its own repo.

Every functional requirement is written in EARS syntax (Ubiquitous / Event-driven / State-driven / Optional / Unwanted behavior) with a stable ID (e.g. `REQ-001`), and acceptance criteria, tests, and evidence trace back to those IDs through the lifecycle.

## ✨ What it registers

| What | Detail |
|---|---|
| **Skills** | `teamwork` + 10 role skills + `overnight` + utility skills (product owner, project manager, team lead, software developer, tester, UI designer, UX designer, business analyst, software architect, QA engineer, README standardization, PR descriptions, versioning, conventional commit messages, conventional branch naming, Python/Rust project setup) |
| **Agent** | `teamwork-worker` — subagent, default worker when no worker agent is configured |
| **Agent** | `repo-orchestrator` — subagent, spawns workers in exactly one repo (nested-orchestrator spawn denied) |
| **Command** | `/tw` — prints the current `.teamwork/state.md` state |

### Branch discipline

When you hand teamwork a task, it creates a `conventional-branch`-named branch for that work at intake (e.g. `feature/<slug>`), based off the trunk branch — instead of doing the work on `main`. The branch is recorded in `.teamwork/state.md`.

### Delivery

At the completion gate, when you explicitly ask to ship — never on silence or a general stage approval — teamwork drafts the PR description with the `pr-description` skill (task branch vs. trunk), pushes the task branch, and creates the PR with `gh pr create`. Local commits never authorize a push or PR; without explicit per-task authorization, teamwork stops at the gate and presents the drafted description.

### Utility skills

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

**Kilo Code** (experimental — mirrors the OpenCode command once the package is published):

```bash
kilo plugin teamwork
```

Then restart your client (or run `/reload`).

**Local checkout** (for development, either client):

```jsonc
// opencode.json(c) — project or global
{
  "plugins": ["./path/to/teamwork"]
}
```

```jsonc
// kilo.jsonc — project or global
{
  "plugin": ["./path/to/teamwork/src/kilo.ts"]
}
```

**Published package** (when available):

```jsonc
// opencode.json(c)
{
  "plugins": ["teamwork"]
}
```

```jsonc
// kilo.jsonc
{
  "plugin": ["teamwork"]
}
```

Both clients load the same `skills/` directory and agent definitions. Kilo has no typed skills field in its config schema, so skills are added loosely via `config.skills.paths`; the nested-orchestrator deny permission is not expressible in Kilo's agent config and is enforced by prompt discipline instead. Not yet verified live inside Kilo.

## 🧭 How it works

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

### Overnight flow

The overnight skill changes the gate policy: only requirements and design wait for you — everything after design runs coordinator-decided, with external actions and hard blockers still stopping for input.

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

## 📦 Project structure

```
├── src/
│   ├── index.ts     # OpenCode entrypoint — registers skills, agents, /tw command
│   ├── kilo.ts      # Kilo Code entrypoint (same skills/agents, config-hook shapes)
│   └── shared.ts    # skill reading + agent/command definitions
├── skills/          # 19 skills — teamwork + 10 roles + overnight + 7 utility
│   └── teamwork/
│       └── references/   # lifecycle, handoffs, worker-contract, commits, checklist
├── package.json
└── LICENSE
```

To extend the skill set, add a directory under `skills/` (e.g. `skills/readme/`) and the plugin picks it up automatically; edit `skills/teamwork/` and `skills/teamwork-*/` to change existing skills.

## ⚙️ Develop

```bash
npm install
npm pack      # build a tarball for local install testing
```

## ⚠️ Limits

- Pre-1.0 — not yet published to npm.
- Multi-repo flow is documented and registered; a live end-to-end two-stage run is still to be exercised before calling it production-ready.
- Kilo Code integration is experimental and not yet verified live.
- No test suite yet; verification is by manual/local use.

## 🚧 Status

Active development — version `0.10.0`, not yet published to npm.

---

<div align="center">
Built for coordinated, reviewable software work — one repository or many.
</div>
