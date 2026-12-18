# Teamwork feature suite design

Status: approved at the Design gate  
Branch: `feature/teamwork-feature-suite`  
Baseline: `4aa0515`

## Components

- `src/state.mjs`: read-only locator/parser for `.teamwork/state.md`; returns narrative, metadata, legacy/corrupt status, and issues.
- `src/git.mjs`: read-only Git status, HEAD, log, and commit verification helpers.
- `src/evidence.mjs`: validates evidence fields and records inconsistencies.
- `src/planner.mjs`: pure dependency graph, parallel waves, cycle warnings, and shared-file warnings.
- `src/commands.mjs`: shared `/tw` report dispatcher for OpenCode and Kilo.
- `tests/*.test.mjs`: zero-dependency `node:test` coverage.

## Metadata schema and fence

Use `## Structured metadata` followed by the first fenced JSON block beneath that heading in `.teamwork/state.md`. Narrative content is preserved. Version 1 contains:

```json
{
  "version": 1,
  "objective": "...",
  "baseline": { "revision": "...", "date": "..." },
  "repos": [
    {
      "path": "...",
      "role": "primary|dependency|infrastructure|documentation",
      "purpose": "...",
      "dependsOn": ["<repo path>"],
      "owns": ["<file path or glob>"]
    }
  ],
  "requirements": [
    { "id": "REQ-001", "acceptance": ["AC-001-1"], "status": "planned|in-progress|done" }
  ],
  "gates": [
    {
      "id": "<gate-id>",
      "stage": "...",
      "scope": "...",
      "baselineRevision": "...",
      "approval": "user",
      "date": "...",
      "invalidated": null,
      "validationResult": "pass|blocked|flagged|null"
    }
  ],
  "evidence": [
    {
      "requirement": "REQ-001",
      "command": "...",
      "exitCode": 0,
      "result": "pass|fail|skipped",
      "timeApprox": "...",
      "commits": ["<hash>"],
      "uncommitted": false,
      "validation": {
        "status": "pass|blocked|flagged",
        "issues": ["..."],
        "override": { "who": "...", "when": "...", "why": "..." }
      }
    }
  ]
}
```

`invalidated` may instead be `{ "reason": "...", "date": "..." }`; `validation` and `override` may be null or omitted. Missing section/fence means legacy narrative-only state. Invalid JSON is a blocker with narrative fallback and no fabricated records. A version other than 1 is an error. Required fields are validated minimally: repo `path`/`role`, gate `stage`/`scope`/`baselineRevision`/`approval`/`date`, and evidence `requirement`/`command`/`exitCode`/`result`/`timeApprox`. Unknown keys are ignored and reported. The coordinator writes metadata; `/tw` never writes state.

## Command behavior

One `/tw` command dispatches `status`, `resume`, `trace <REQ-ID>`, and `history`, defaulting to `status`. Unknown subcommands and missing trace IDs produce explicit usage errors. OpenCode and Kilo share the runner; other installer templates carry the same guidance with prompt-only limitations.

- `status`: dashboard from metadata and evidence validation; missing state produces explicit “no state” output and a next step; incomplete evidence is never presented as a passed gate.
- `resume`: read-only reconciliation using Git status/HEAD/log; drift covers tracked changes and new files while excluding `.teamwork/`; stale or invalidated approvals are flagged; missing/unreadable state stops reconciliation; no snapshot is written.
- `trace <REQ-ID>`: metadata is authoritative for recorded evidence and gates, while `docs/feature-suite-requirements.md` supplies acceptance-criteria coverage. Report `requirement not declared`, `test missing`, `evidence missing`, `gate not recorded`, or `unverified evidence` as applicable; unknown IDs error; no pass without evidence.
- `history`: sort gate records by date, show baseline revisions, and mark invalidations with reasons without inventing records or dates.

The OpenCode `prompt.text` argument shape is unverified. Implementation must confirm it; if arguments do not flow, the command falls back to `status` and subcommand guidance remains prompt-only.

## Planner library

`src/planner.mjs` exports a pure `plan(repos)` function returning `{ waves, cycles, sharedFiles, rows }`. It uses dependency ordering, detects cycles, reports overlapping `owns` declarations, and includes each repo’s owner role and wave position. There is no `/tw plan` subcommand. `/tw status` may embed a compact schedule when multi-repo metadata declares dependencies; the coordinator retains assignment ownership.

## Evidence validation boundary

`src/evidence.mjs` checks command, integer exit code, result, approximate time, commit hashes with read-only Git verification, and `uncommitted` against filtered Git status. It returns `PASS — evidence verified`, `BLOCKED — <issues>`, or `FLAGGED — <issues>` without a skip flag. An override exists only with explicit user approval and a recorded who/when/why reason. This is deterministic command-layer validation, not an OpenCode runtime gate veto. Non-OpenCode clients remain prompt-only.

## Installer smoke tests

`tests/installer-smoke.test.mjs` uses temporary directories and `node:test` to cover Claude Code, Codex, Gemini CLI, Cursor, and Kilo Code: expected files, marker idempotence, agent prompts where applicable, Cursor no-clobber, and Kilo forwarding. Failures are visible per client. OpenCode native load-path verification is marked unverified unless a reliable runtime load check is available; live-client sessions and format drift are not claimed.

## Compatibility and risks

Legacy state remains readable and labeled; corrupt metadata falls back to narrative with a blocker; no automatic migration occurs. Remaining risks are the unverified `prompt.text` invocation shape, plugin runtime version drift, best-effort requirements-document parsing, and temp-dir tests not proving live-client behavior.
