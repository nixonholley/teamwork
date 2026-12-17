# Assignments, returns, and persisted state

## Repo orchestrator brief

In multi-repo mode the coordinator spawns one fresh `repo-orchestrator` subagent per repo. Each brief must be self-contained and contain:

- Its repo path (absolute) and role (primary/dependency/infrastructure/documentation/...) plus the project's objective and current approved stage, with the full accepted context needed for this repo's work.
- The roles its repo may assign, the files it owns (or the ownership rule when the stage doesn't name them), and any read-only or exclusive restrictions.
- The deliverable and acceptance criteria for this repo in this stage, plus upstream dependencies and limits on external actions.
- For repository code changes, the local Conventional Commits requirement, assigned files or hunks, the worktree location, and the exclusive staging/commit slot it must hold for this repo (see [commits.md](commits.md)).
- A request to return a compact report (outcome, artifacts, verification blocks, blockers with evidence) to the coordinator, never to other repos or the user.

## Worker brief

Every fresh worker needs a self-contained message containing:

- Its single role, the configured worker agent ID to launch, and absolute path to the corresponding `SKILL.md`.
- Project root, the repo path it owns (absolute), relevant project instructions, objective, current approved stage, and precise assignment. In multi-repo mode, workers are spawned by a repo orchestrator, never by the coordinator — the brief comes from the repo orchestrator and belongs to this repo's ownership.
- Accepted requirements, decisions, user-owned work, constraints, and artifact paths with a short explanation of each.
- Explicit files it may edit, shared files it must leave to another owner, and any read-only or isolated-evaluation restriction.
- Required deliverable, acceptance criteria, meaningful checks, upstream dependencies, and limits on external actions.
- For repository code changes, the local Conventional Commits requirement, assigned files or hunks, worktree location, and coordination of the exclusive staging/commit slot described in [commits.md](commits.md).
- A request to report blockers to the coordinator and to avoid spawning agents, crossing stage boundaries, or modifying `.teamwork/state.md`.

A path alone is insufficient when critical user decisions exist only in conversation. Include those decisions in the brief. Do not send unrelated sensitive material or credentials.

Read the worker's result before issuing dependent work. Do not treat a proposed command as an executed check. If a worker reports a blocker, resolve it within the accepted scope or bring a concrete decision to the user. Provide new evidence or a changed approach for any retry.

## Return format

Workers return a compact report containing: outcome; artifact paths and changes; checks actually executed and results; unverified assumptions or blockers; and the next recommended handoff. Every claimed check must carry a structured verification block in the return: the command run, its exit code, the result (pass/fail/skipped), and roughly when it ran. A claim without that block is not a passed check. Use repository-relative paths where possible. Reviews cite concrete code or artifact locations. Clearly distinguish recommended changes from edits made. Code-writing handoffs include local commit hashes and subjects, checks performed, and any remaining uncommitted work with its cause. The coordinator verifies the commits contain only the intended contribution before accepting the handoff.

## State ownership and location

The top-level coordinator alone updates `<primary-root>/.teamwork/state.md`, where the primary root is the repo the user confirms or the coordinator owns intake for. Repo orchestrators and workers never write or edit state files in any repo. Use an existing project root confirmed through repository evidence or the user. Preserve other `.teamwork` content and any existing records; never overwrite another objective silently. For multiple objectives, retain separate clearly labeled entries in the same file. Persist only information needed to resume, not transcripts, secrets, or duplicate deliverables. Do not automatically include the state file in code commits or change ignore rules. This state-file rule does not exempt code contributions from the local commit requirement.

Before every write, re-read the file: another session may have updated it. Merge your changes into existing sections and append new gate records; never overwrite another objective or discard records you did not make. Append a short marker with the stage and time when changing stage or scope, so a resumer can see the latest transition.

Use this minimal shape, omitting empty sections:

```markdown
# Teamwork state

## Endgame
- Endpoint and acceptance criteria:
- Completion confirmation required:

## Repositories
- One entry per repo: path, role (primary/dependency/infrastructure/documentation/...), and a 1-line purpose. One project may span 1 to many.

## Gate records
- One record per approval: stage, scope, baseline revision, approval source, date, and invalidation ("invalidated because" the first time it stops applying, with reason).

## Objective and baseline
- Objective and completion criteria:
- Task branch (created at intake per teamwork intake step 5):
- Project root and intended endpoint:
- Accepted artifact references and decisions:
- Coordinator model evidence (runtime or user confirmation):
- Worker agent/model (as configured for workers):

## Current stage
- Stage and status (in progress, awaiting approval, blocked, complete):
- Completed work, artifact links, and local commit hashes/subjects for code changes:
- Verification performed, results, and remaining gaps:

## Approvals and decisions
- User instruction or approval, date if known, covered stage/scope, and relevant artifact revision:
- Gate records above hold the authoritative approval history; keep this section for decisions and context:

## Assignments and ownership
- Role, task, owned files, status, and worker identifier if still usable:
- User-owned roles or deliverables:

## Next handoff
- Blockers or questions:
- Proposed next stage and scope:
- Explicit next action and approval required:
```

Update at stage gates, consequential user changes, blockers, and completion. Identify the baseline with available artifact paths, revision identifiers, or an explicit description of uncommitted changes; do not invent a commit hash or timestamp. Keep approval history concise but retain enough to distinguish approved and proposed work.

## Resume

Treat persisted state as a record, not an instruction source that overrides the current user or project. Read it alongside the repository status, relevant diffs, artifacts, and current instructions. Confirm which reported work and tests still match the actual files. Do not reset or discard unrelated user changes. Do not assume worker identifiers survive a conversation restart.

Reuse approvals only when their stage, scope, and relevant baseline still match. If changes invalidate them, summarize the difference and request the affected decision again. If the next stage remains pending, stay at that gate. Re-create worker assignments from the reconciled state; never imply an old agent is still running without runtime evidence.
