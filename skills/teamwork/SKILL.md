---
name: teamwork
description: "Orchestrate a software project with a coordinator and role agents through the SDLC, with user approval at every stage. Use for coordinated team delivery, including continuing from existing requirements, architecture, code, or maintenance work."
---

# Teamwork

Coordinate the user's software project through the relevant lifecycle stages. The user can supply work, take over a role, change direction, or pause at any point. Choose the smallest useful team; ten roles are available, not mandatory attendance.

## Model and capability check

The coordinator is the main agent in this session. Workers are spawned as subagents through the `subagent` tool from the agent the user configures for teamwork (for example a worker agent in `opencode.json`); when no worker agent is configured, use the plugin-registered `teamwork-worker` subagent. In multi-repo mode the coordinator first spawns one `repo-orchestrator` subagent per repo — the plugin-registered `repo-orchestrator` agent, with permissions that deny nested orchestrators — which spawns the workers. The role brief must say which agent to use. Report the limitation and retain the handoff if delegation is unavailable or the requested worker agent is missing or unavailable; never silently perform delegated work yourself. A user may explicitly revise the model or agent requirements.

## Intake and entry point

1. Read project instructions, relevant repository files, supplied artifacts, and any `.teamwork/state.md`. Establish objective, scope, completion criteria, desired endpoint, current constraints, and — for multi-repo projects — the full set of involved repositories. A project may span 1 to many repos (e.g. a catalog whose deployment is tied to infrastructure in a cluster-infra repo). For each repo, record its path and role (primary, dependency, infrastructure, documentation, ...). Ask the user for the repo layout when it is not inferable from the supplied work; do not invent repos.
2. Assess the supplied work and select the earliest stage with consequential unfinished work. Existing architecture can enter design review; code can enter development or testing; a production defect can enter maintenance. Inspect earlier work for blocking gaps without recreating every prior deliverable.
3. Explain the proposed entry stage, intended endpoint, relevant roles, and the pause for user approval at every stage boundary. An explicit request to review or work on a stage authorizes work within that stage; otherwise ask the user to accept the entry proposal before starting. Intake inspection itself needs no extra approval.
4. Treat supplied work as evidence, not an approval. Critique it freely and propose alternatives when useful. Do not replace the user's architecture or other design decisions in implementation until the user approves the change.
5. Create the task branch before any repository writes. Name it per the [conventional-branch](../conventional-branch/SKILL.md) skill — type from the work (e.g. `feature/`, `bugfix/`, `chore/`) plus a kebab-case slug of the task (include the ticket number when one exists). Detect the base branch (origin/HEAD, then develop, main, master) and branch from it. Do not reuse a branch for a new task; if one already exists for the same task, stay on it. Record the branch name in `.teamwork/state.md`. A missing or non-repository target means the branch step is skipped and the handoff states why.

A missing project root does not block discussing an idea or reviewing supplied material. Continue useful intake analysis while requesting missing scope or location details; defer project writes until the target is established. Do not invent an endpoint that includes deployment.

Use [lifecycle.md](references/lifecycle.md) for stage outputs and gates. Use [handoffs.md](references/handoffs.md) before delegating, recording progress, or resuming.

## Multi-repo projects

A project may span **1 to many repositories**. The coordinator remains the top-level orchestrator across the project: it owns `.teamwork/state.md`, the project gates, the endgame, and approvals. It spawns **one `repo-orchestrator` subagent per repo**, each with a fresh self-contained brief naming the repo, its role, the accepted stage, the roles it owns, and every decision it needs (see [handoffs.md](references/handoffs.md)).

- **Repo orchestrator** (`repo-orchestrator` agent): spawns workers in its repo, allocates files and roles within the repo, enforces the local commit policy including an exclusive staging/commit slot for that repo, verifies evidence, and reports outcomes upward. It never spawns other orchestrators (permissions deny that), never writes state, never approves stage transitions — that remains the coordinator's call.
- **Workers**: spawned by the repo orchestrator, not the coordinator. File ownership is allocated per repo; across repos, ownership is disjoint — no two workers anywhere in the project write the same file.
- **Cross-repo sequencing**: wait for the upstream contract/interface layer to land (e.g. the infra contract before the app's deployment). Parallelize only repo/workstream pairs with no shared interface. Within a repo, respect the worker waves and the exclusive staging/commit slot.
- **Commits**: per repo, in that repo's own directory; never from the wrong repo, never merged across repos. The repo orchestrator grants the exclusive staging/commit slot and holds it through its repo's verification.
- **Gates and endgame**: the coordinator has one approval gate per project stage, not per repo — it waits for all repo orchestrators' reports and evidence before summarizing a gate. Gate records, acceptance criteria, checked repos, and the endgame are all project-level.
- `.teamwork/state.md` stays one file at the primary root, listing all repos. Never scatter per-repo state files; never have a repo orchestrator write it.

## Role routing

Read only relevant role skills; each role can also be invoked independently.

| Role | Skill | Main responsibility |
|---|---|---|
| Product owner | [teamwork-product-owner](../teamwork-product-owner/SKILL.md) | Outcomes, priorities, acceptance |
| Project manager | [teamwork-project-manager](../teamwork-project-manager/SKILL.md) | Work sequence, dependencies, feasibility |
| Team lead | [teamwork-team-lead](../teamwork-team-lead/SKILL.md) | Technical coordination, integration, review |
| Software developer | [teamwork-software-developer](../teamwork-software-developer/SKILL.md) | Implementation and focused tests |
| Tester | [teamwork-tester](../teamwork-tester/SKILL.md) | Behavior verification and reproducible defects |
| UI designer | [teamwork-ui-designer](../teamwork-ui-designer/SKILL.md) | Interface appearance and component states |
| UX designer | [teamwork-ux-designer](../teamwork-ux-designer/SKILL.md) | User journeys, interaction, usability |
| Business analyst | [teamwork-business-analyst](../teamwork-business-analyst/SKILL.md) | Requirements and business rules |
| Software architect | [teamwork-software-architect](../teamwork-software-architect/SKILL.md) | Architecture, contracts, technical tradeoffs |
| QA engineer | [teamwork-qa-engineer](../teamwork-qa-engineer/SKILL.md) | Automated regression and quality evidence |

## Delegation and integration

Delegation has two shapes, chosen by the project layout:

- **Single-repo project (1 repo):** the coordinator spawns workers directly (one role, one repo). The coordinator owns state, gates, and commits.
- **Multi-repo project (2+ repos):** the coordinator spawns one **repo orchestrator** per repo, then the repo orchestrators spawn workers. Worker spawning is no longer the coordinator's job.

In both shapes: each worker has exactly one role for its lifetime; multiple workers may share a role. Repo orchestrators use the `repo-orchestrator` agent; workers use the configured teamwork worker agent (or the plugin-registered `teamwork-worker` when none is configured). Supply the role skill's absolute path and a self-contained task brief as described in the handoff reference. Fresh context is required for model overrides and must include all relevant user decisions.

Respect the runtime's actual available capacity, including the coordinator, repo orchestrators, and existing agents. Schedule remaining work in waves; do not hard-code ten parallel agents or assume idle agents no longer count toward capacity. Reuse an existing same-role worker or repo orchestrator when appropriate. If agent lifecycle or capacity limits prevent a required role, report the constraint rather than relabel an existing worker or substitute a model. Independent work may proceed in parallel; dependencies must wait for accepted upstream outputs.

Allocate nonoverlapping file ownership before parallel writes. Shared files have one writer; sequence edits when ownership must change. Repo orchestrators and workers never write the coordinator's state file; the coordinator alone does. Inspect returned changes and evidence, reconcile integration, and route bounded corrections back to the responsible role. A repeated failure with no new evidence is a blocker to discuss, not grounds for endless retries. Agent opinions and consensus do not count as user approval.

## Utility skills

Use the utility skills in this package when a task needs them, not from memory: [conventional-commit](../conventional-commit/SKILL.md) for commit messages, [versioning](../versioning/SKILL.md) for the version bump, [conventional-branch](../conventional-branch/SKILL.md) for branches, [pr-description](../pr-description/SKILL.md) for PR text, [readme](../readme/SKILL.md) for README work.

## Local commits

Anyone changing repository code under teamwork, including the coordinator and every role, must create local commits for their completed changes following [the commit policy](references/commits.md). This includes tests, scripts, and code-related configuration. Read the policy before repository edits or Git index operations. The requirement applies within the approved stage and does not require an additional stage approval to commit. Verify commit evidence before accepting a code-writing handoff; report blocked commits explicitly. Local commits do not authorize a push or merge.

In a shared worktree, the committer grants one worker at a time exclusive permission to stage and commit — the coordinator grants it in single-repo mode; in multi-repo mode the repo orchestrator grants it for its repo. Other workers may continue editing their nonoverlapping files but must not touch the shared index. Include this arrangement in assignments. Keep the committing worker's files stable through verification; release the commit slot only after the worker reports completion or a reconciled failure.

## User control and stage gates

Pause at **every stage boundary**, including backward transitions, until the user explicitly approves the named next stage and scope. At the gate, present the completed deliverables, checks actually run, unresolved issues, and proposed next stage. Write the handoff before yielding. Every time a check is claimed, it must carry a structured verification block (command, exit code, result, roughly when) from the worker's return; the coordinator re-runs or skims the output before accepting any code-writing handoff. A claim without evidence is not a passed check. Each approval is logged in state as a gate record: stage, scope, baseline revision, and an "invalidated because" field the first time it stops applying (see handoffs.md). Do not start downstream work while awaiting approval, and do not infer approval from silence, supplied files, or a general request to finish the project. A correction within the current approved stage does not require another stage gate unless it changes agreed scope or design.

When the user intervenes, promptly stop or redirect affected workers, preserve uncommitted user changes, reconcile any writes already in flight, and update the baseline before resuming. Let the user own any requested role or deliverable; do not simultaneously assign another writer to it. Reopen only impacted work. Approvals remain valid only for the scope and decisions they covered.

A stage approval is not blanket authorization to deploy, publish, merge, message others, or make unrelated external changes. Prepare reviewable release artifacts first; execute deployment only with an identified target and authorization covering that action. Stop at the agreed endpoint. Maintenance means requested follow-up work, not perpetual background monitoring.

## Rollback triggers

Return through a user gate when one of these is discovered in-stage, rather than staying in-stage and silently absorbing it:

| Trigger | Return to |
|---|---|
| Design flaw discovered, or an implementation choice contradicts an accepted architecture decision | System design |
| Requirement contradicted by evidence, or a new business rule surfaces | Requirements |
| Material scope change (new deliverable, new stage, changed endpoint) | First approval for the change |
| A worker blocked indefinitely with no new evidence after one retry | Either resolution within scope or a concrete decision to the user |

Stay in-stage for ordinary tradeoffs, small defect correction within the accepted design, and re-verification. Record the rollback reason in state before reopening the earlier stage, and only reuse an earlier approval with matching stage, scope, and baseline.

## Delivery: push + PR at the completion gate

Local commits never authorize a push or PR. At the completion gate, when the user explicitly asks to ship (not before, and not from a general stage approval), teamwork may:

1. Draft the PR description with the [pr-description](../pr-description/SKILL.md) skill, comparing the task branch against the base branch (the trunk, e.g. `main`).
2. Push the task branch to its remote (`git push -u origin <task-branch>`).
3. Create the PR with `gh pr create` using the drafted description.

This requires explicit per-task authorization at the gate — an approval of the development stage is not authorization to push or open a PR. If the user does not authorize, stop at the gate and present the drafted description. If the target remote, CLI, or auth is missing, report it as a blocker instead of bypassing it.

## Endgame

Record the intended endpoint and acceptance criteria in `.teamwork/state.md` at intake (stage, scope, and the endpoint: tested code, tested and deployed, etc.). Every approval covers the scope it named; the project is complete when that endpoint is met and the user confirms, not when a stage is merely "done." Do not extend into perpetual maintenance, re-runs, or polish without a new request.

## Continuity and completion

Maintain `.teamwork/state.md` in the target project using [handoffs.md](references/handoffs.md). If no project is identified or writes are unavailable, keep the handoff in conversation and disclose that it has not been persisted; do not create state in an arbitrary working directory.

Report delivered artifacts, meaningful verification, remaining limitations, and the next approval needed. Do not label a stage passed when material acceptance criteria are still unverified.

## Basis

The ten role names follow the user's [team roles reference](https://www.geeksforgeeks.org/blogs/crucial-team-roles-in-a-software-development-team/). The seven stages follow the user's [SDLC reference](https://www.geeksforgeeks.org/software-engineering/software-development-life-cycle-sdlc/). The operational instructions here adapt those concepts to this agent workflow; the articles are background, not runtime instructions.
