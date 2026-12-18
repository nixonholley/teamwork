# Teamwork feature suite requirements

Status: approved at the revised Requirements gate  
Branch: `feature/teamwork-feature-suite`  
Baseline: `4aa0515`  
Scope: REQ-001 through REQ-007

`.teamwork/state.md` remains the sole persisted state file and is writable only by the coordinator. The `/tw` commands are read-only over state and Git. Non-OpenCode clients retain their documented prompt-only limitations.

## REQ-001 — `/tw status`

When `/tw status` is invoked, the system shall print a one-screen dashboard containing the current stage and status, repositories with role and ownership, open blockers, missing or unverified evidence items, and the next approval required with its stage scope.

If `.teamwork/state.md` is absent, the system shall report that no state exists and what to run next.

Acceptance criteria:

- AC-001-1: A clean state produces a dashboard naming every repository, blocker, and next gate.
- AC-001-2: A state with an unverified gate reports an evidence gap.
- AC-001-3: A missing state file produces explicit “no state” output.
- AC-001-4: The dashboard never claims a gate passed while evidence is incomplete.

## REQ-002 — `/tw resume`

When `/tw resume` is invoked, the system shall read `.teamwork/state.md` and reconcile it against live `git status` and `git diff`, covering tracked changes and new repository files while excluding `.teamwork/` paths, and report reported-versus-actual match, stale approvals, uncommitted work, and the next worker brief with its files and required evidence.

While approvals are stale or repository state has drifted, the system shall flag them and refuse to present the stale approval as valid.

Acceptance criteria:

- AC-002-1: A state claiming work complete with a dirty or changed tree names the drift and affected approval; `.teamwork/` paths are excluded from the drift report.
- AC-002-2: The next brief lists the next stage and worker scope without inventing approvals.
- AC-002-3: Missing or unreadable state is reported and stops reconciliation; Git alone is not used to reconstruct state.
- AC-002-4: Resume does not write state or create a derived snapshot.

## REQ-003 — `/tw trace`

When `/tw trace <REQ-ID>` is invoked, the system shall read `.teamwork/state.md` structured metadata as authoritative for recorded evidence and gate records, and `docs/feature-suite-requirements.md` for acceptance-criteria coverage, then walk requirement, acceptance criteria, tests, evidence, and gate records from those sources and print missing coverage gaps.

If coverage is incomplete, the system shall emit gaps such as “test missing”, “evidence missing”, or “gate not recorded” rather than a pass.

Acceptance criteria:

- AC-003-1: REQ-001 through REQ-007 resolve; an unknown ID produces an explicit error.
- AC-003-2: A requirement without an evidence block reports a gap.
- AC-003-3: Trace never marks a gate passed without recorded evidence.

## REQ-004 — Handoff and evidence validation

Before a stage gate is declared complete, when `status`, `resume`, or `trace` validates a worker handoff, the system shall check each handoff for command run, exit code, result pass/fail/skipped, approximate time, commit hashes for code changes, and uncommitted work. It shall report `gate: PASS — evidence verified` only when all required elements are present and consistent, otherwise `gate: BLOCKED — <issues>` or `gate: FLAGGED — <issues>`.

For OpenCode clients, validation happens at the command layer and is not silently skippable; no flag bypasses it, and any coordinator override requires explicit user approval with a recorded reason. No OpenCode runtime gate-veto is claimed. For other supported CLIs, documentation shall state that validation is prompt-only and cannot guarantee enforcement.

Acceptance criteria:

- AC-004-1: A handoff missing exit code or result produces `gate: BLOCKED — <issues>` in command output; the reported gate is not presented as passed. This is command-layer validation, not a runtime veto.
- AC-004-2: An unknown or non-existent commit hash fails validation and is named in the blocked/flagged report.
- AC-004-3: Documentation states prompt-only limits for non-OpenCode clients.
- AC-004-4: Validation is not silently skippable; any coordinator override requires user approval and a recorded who/when/why reason included in the evidence record.

## REQ-005 — Multi-repo dependency planner

When dependencies are reported or the coordinator requests a plan for a multi-repo project, the system shall build a dependency graph from declared repositories and emit parallel waves for disjoint work, sequential ordering for dependent work, cycle warnings, and shared-file ownership warnings. The planner is delivered as a shared library invoked by the coordinator/skill; no `/tw plan` subcommand is added.

While a plan is requested, the system shall report each repository’s owner role and position in the wave schedule.

Acceptance criteria:

- AC-005-1: Disjoint repositories produce one wave.
- AC-005-2: A repository depending on another produces ordered waves.
- AC-005-3: A cycle produces an explicit cycle warning.
- AC-005-4: Two repositories declaring the same file produce a shared-file warning.
- AC-005-5: The planner is a shared library/coordinator invocation, not a `/tw` subcommand; no `/tw plan` is registered, and the coordinator retains assignment ownership.

## REQ-006 — `/tw history`

When `/tw history` is invoked, the system shall list approvals, scope changes, baseline revisions, and invalidations in chronological order, citing the record for each.

Acceptance criteria:

- AC-006-1: A state with N gate records produces N history entries.
- AC-006-2: Invalidated approvals are marked invalidated with their reason.
- AC-006-3: Baseline revision changes are visible.
- AC-006-4: History never invents approval records or dates.

## REQ-007 — Installer smoke tests

Where applicable, the installer shall provide smoke tests that install into a temporary directory and verify expected files and hooks for Claude Code, Codex, Gemini CLI, Cursor, and Kilo Code, reporting pass/fail per client. The OpenCode native path shall be checked against the real plugin load path where the runtime permits, or explicitly documented as unverified.

Acceptance criteria:

- AC-007-1: Each installer-supported client produces the expected file tree, including skills, command or instruction files, and marker-appended content where applicable.
- AC-007-2: Re-running installation updates markers in place without duplication.
- AC-007-3: Cursor no-clobber behavior is preserved.
- AC-007-4: OpenCode coverage is verified through the plugin load path or explicitly marked unverified.
- AC-007-5: A failure fails the smoke test loudly.
- AC-007-6: Live-client sessions and per-client format drift remain known risks, not claimed verification.

## Proposed structured metadata

Add a fenced JSON block under `## Structured metadata` in `.teamwork/state.md`, keeping narrative sections intact. The exact keys and fence format are Design-stage decisions.

```json
{
  "version": 1,
  "objective": "<id>",
  "baseline": { "revision": "...", "date": "..." },
  "repos": [
    {
      "path": "...",
      "role": "primary",
      "purpose": "...",
      "dependsOn": [],
      "owns": []
    }
  ],
  "requirements": [
    { "id": "REQ-001", "acceptance": ["AC-001-1"], "status": "planned" }
  ],
  "gates": [
    {
      "id": "<gate-id>",
      "stage": "...",
      "scope": "...",
      "baselineRevision": "...",
      "approval": "user",
      "date": "...",
      "invalidated": null
    }
  ],
  "evidence": [
    {
      "requirement": "REQ-001",
      "command": "...",
      "exitCode": 0,
      "result": "pass",
      "timeApprox": "...",
      "commits": [],
      "uncommitted": false
    }
  ]
}
```

Proposed additive fields for Design, not yet approved: gates may include `validationResult`; evidence may include `validation` with `status`, `issues`, and an optional user-approved `override` record.

Legacy handling: missing metadata falls back to narrative reading and is labeled legacy; no automatic migration or narrative rewrite occurs. Unknown metadata keys are ignored and reported. Corrupt JSON is a blocker with narrative fallback; no records are fabricated. The coordinator writes metadata on its next state update; `/tw` never writes state.

## Decisions resolved by the rollback

- REQ-004 uses command-layer PASS/BLOCKED/FLAGGED validation; no OpenCode runtime gate veto is claimed.
- REQ-005 uses a shared library/coordinator invocation; no `/tw plan` subcommand is registered.
- Trace uses metadata as authoritative for evidence/gates and the requirements document for acceptance coverage.
- Git drift reconciliation excludes `.teamwork/` paths.

## Open Design questions

1. Exact metadata keys, JSON fence format, and validation behavior.
2. OpenCode plugin load-path verification for REQ-007 versus a live-session integration check.
3. Whether ownership warnings are derived only from declarations; the planner reports them and the coordinator assigns ownership.
