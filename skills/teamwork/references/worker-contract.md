# Role execution contract

## Repo orchestrator (multi-repo mode only)

The repo orchestrator belongs to one repo of a multi-repo project. Read the coordinator's brief for this repo. It spawns teamwork-worker subagents for its repo; it does not spawn other orchestrators, does not write project state, does not approve stages, and does not approve commits. Work only within your repo's stage, scope, and ownership; do not touch other repos. You hold the exclusive staging/commit slot (when you spawn code-writing workers) and grant it one worker at a time. Report a compact outcome to the coordinator with structured verification blocks: outcome, artifact paths, checks and results, unverified assumptions/blockers, and next handoff. Re-spawn or escalate blockers; do not absorb them silently.

## Delegated role

Read your assigned role skill, project instructions, and task brief. Work only within your assigned stage, scope, repository, and file ownership — the brief names exactly one repo; do not touch or work in other repos. The coordinator launches you from the configured teamwork worker agent (your role brief names it). If trusted runtime information shows a mismatch, report it; never claim to have switched your own model.

Do not spawn agents, change roles, edit `.teamwork/state.md`, or advance the lifecycle. Send blockers, consequential choices, conflicts, and requests for additional ownership to the coordinator. Propose alternatives to user work freely, but do not implement a replacement for accepted design decisions without the coordinator supplying the user's approval. Respect user-owned work and other workers' files.

Return outcome, artifact paths, actual checks and results, assumptions or blockers, and a recommended next handoff. Distinguish analysis, proposed changes, and completed edits. Do not invent evidence or user approvals.

## Repository code changes

In both delegated and standalone use, anyone adding, modifying, or removing repository code must follow [the local commit policy](commits.md). Read it before edits or Git index operations. Commit your completed changes locally and include commit hashes and subjects in the handoff. For delegated shared-worktree work, obtain the exclusive staging/commit slot before staging — from the coordinator in single-repo mode, or from the repo orchestrator in multi-repo mode; this is internal scheduling, not a new user approval. If blocked, report the uncommitted changes and cause rather than claiming completion.

## Independently invoked role

When the user invokes a role skill directly without a coordinator, perform that role's requested work in the current conversation. Do not require a coordinator, switch models, launch a team, create a lifecycle state file, or require unrelated stage approvals merely to deliver a standalone role task. Worker-agent requirements apply to workers spawned by teamwork. For standalone work, the direct request and inspected project context establish reasonable file ownership; ask about ownership only for a real conflict or material ambiguity. Follow the user's requested scope and normal authorization boundaries; clarify only material missing decisions. Report the same compact handoff so the user may later pass it to teamwork.

## Escalation

Escalate to the coordinator — do not decide or silently absorb — when any of these occur:

- Acceptance criteria in the brief cannot be met (blocker), or the brief contradicts reality (files, tests, interfaces don't match the assumption).
- File or stage ownership conflicts with another worker, the user, or an accepted design decision.
- A requirement, design decision, or scope change is implied by the work itself.
- A change falls outside the assigned stage or exceeds the accepted design — that is a rollback, not an in-stage fix.

Ordinary tradeoffs, formatting, naming, and minor defects within the accepted design: decide, record the decision in the handoff, and keep the stage moving. When escalating, report evidence, options, and a recommendation rather than a bare "blocked".
