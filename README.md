<div align="center">

# 🤝 teamwork

**Multi-repo, multi-role AI software delivery — orchestrated by OpenCode, gated by you.**

![version](https://img.shields.io/badge/version-0.8.0-blue?style=flat-square)
![license](https://img.shields.io/badge/license-MIT-green?style=flat-square)
![skills](https://img.shields.io/badge/skills-18-purple?style=flat-square)
![agents](https://img.shields.io/badge/agents-2-orange?style=flat-square)

</div>

---

`teamwork` is an [OpenCode](https://opencode.ai) plugin that installs the **teamwork** skill set — a coordinated, stage-gated SDLC where one agent orchestrates a team of role-based agents, with every stage boundary paused for your explicit approval.

Single-repo projects run a flat flow — the main agent ("the coordinator") spawns workers directly. Multi-repo projects run a two-tier flow — a top-level coordinator spawns **one `repo-orchestrator` per repo**, and each repo orchestrator spawns workers inside its own repo.

---

## 📦 What it registers

| What | Detail |
|---|---|
| **Skills** | `teamwork` + 10 role skills + `overnight` + `readme` + `pr-description` + `versioning` + `conventional-branch` (product owner, project manager, team lead, software developer, tester, UI designer, UX designer, business analyst, software architect, QA engineer, README standardization, PR descriptions, versioning, conventional branch naming) |
| **Agent** | `teamwork-worker` — subagent, default worker when you haven't configured one |
| **Agent** | `repo-orchestrator` — subagent, spawns workers in exactly one repo (nested-orchestrator spawn denied) |
| **Command** | `/tw` — prints the current `.teamwork/state.md` state |

## 🚀 Utility skills

Six standalone skills that work in any repository — not just this one:

- 📝 `readme` — standardize or regenerate a repo's `README.md` into the house format (badges from the manifest, sections from what the repo actually does), grounded in the real contents.
- 🤖 `pr-description` — draft a concise, evidence-based PR description from the current branch's commits and diff, grounded only in git facts.
- 🔖 `versioning` — follow semver on every completed change: decide the bump from the change itself (fix = patch, feature = minor, breaking = major), update the files carrying the version, and commit the bump as its own `chore: bump version to X.Y.Z`.
- 🌿 `conventional-branch` — name branches following the Conventional Branch 1.1.0 spec: purpose prefixes (`feature/`, `bugfix/`, `hotfix/`, `release/`, `chore/`), strict lowercase kebab-case descriptions, and a copy-paste-ready workflow.
- 🐍 `python-project-setup` — bootstrap a new Python project: `uv init`, `src/`/`tests/`/`docs/`/`docker/` folders, an empty gitignored `.env`, and a `main.py` entrypoint with a pydantic-settings env-driven `Settings` class. Optional Vite + React + TypeScript frontend in `frontend/`.
- 🦀 `rust-project-setup` — the same for Rust: `cargo init`, the same folders, empty gitignored `.env`, and a `src/main.rs` entrypoint with a figment + validator env-driven `Settings`. Optional Vite + React + TypeScript frontend in `frontend/`.

All six appear as available skills after install and are invocable by name, alongside the teamwork skill set.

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

Both load the same `skills/` directory and agent definitions.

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

Then the teamwork skill set (`teamwork`, `overnight`, `teamwork-*`) and the utility skills (`readme`, `pr-description`, `versioning`, `conventional-branch`) appear as available skills, and `/tw` lists the current state.

**Kilo Code** — the same skills and agents are shared with the OpenCode entrypoint, with the config-hook shapes following Kilo's official docs (plugins are experimental in Kilo). Skills are discovered automatically; the plugin registers the two agents and the `/tw` command via Kilo's `config` hook. Not yet verified live inside Kilo.

---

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

```mermaid
flowchart TD
    A[Intake + planning] --> R[Requirements]
    R -->|gate: deliverables + checks + open issues| U((You))
    U -->|approve| D[Design]
    D -->|gate: deliverables + checks + open issues| U
    U -->|approve| DEV[Development]
    DEV --> T[Testing]
    T --> E[Endgame: state.md + compact report]
    DEV -.->|external action or hard blocker| U
    T -.->|external action or hard blocker| U
```

### Coordinator ↔ state

```mermaid
flowchart LR
    CO[Coordinator] -->|read + merge| S[.teamwork/state.md<br/>primary root]
    S --> CO
    CO -->|append gate record| S
    U((You)) -->|approve / redirect| CO
```

## 🗂️ state.md shape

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

One file at the primary root; repo orchestrators and workers never write it.

## ⚙️ Develop

```bash
npm install
npm pack      # build a tarball for local install testing
```

`src/index.ts` registers skills from `skills/`, the `teamwork-worker` and `repo-orchestrator` agents, and the `/tw` command. To extend the skill set, add a directory under `skills/` (e.g. `skills/readme/`, `skills/pr-description/`, `skills/versioning/`, `skills/conventional-branch/`) and the plugin picks it up automatically; edit `skills/teamwork/` and `skills/teamwork-*/` to change them.

## ⚠️ Status

Pre-1.0 (`0.6.1`). Not yet published to npm. Multi-repo flow is documented and registered; a live end-to-end two-stage run is still to be exercised before calling it production-ready.

---

<div align="center">
Built for coordinated, reviewable software work — one repository or many.
</div>
