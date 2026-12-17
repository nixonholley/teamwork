---
name: versioning
description: "Follow semver for every completed change and auto-update versions as you work; use when making or committing code changes in a versioned repository."
---

# Versioning

Every completed change follows [Semantic Versioning 2.0.0](https://semver.org/): `MAJOR.MINOR.PATCH`, with pre-release and build metadata where relevant. The three numbers are:

- **PATCH** (`0.3.0` → `0.3.1`) — a backward-compatible bug fix.
- **MINOR** (`0.3.0` → `0.4.0`) — a new backward-compatible feature or enhancement.
- **MAJOR** (`0.3.0` → `1.0.0`) — a breaking change: removed, renamed, or changed incompatible behavior.

## Decision rule (agent work)

Before committing a completed change, decide the bump size from the change itself:

- Bug fix, no behavior change beyond the fix → **patch**
- New feature, new capability, backward-compatible addition → **minor**
- Breaking change, removal, or incompatible behavior → **major**

Pre-1.0 (`0.x.y`): the same mapping applies — feature → minor, fix → patch, breaking → major.

## Files to touch on every completed change

Keep versions consistent across the repo, not just in one place:

- `package.json` — top-level `version`
- `package-lock.json` — top-level `version` and the locked package's `version` entry (lockfile may be gitignored; update it on disk anyway so local builds stay consistent)
- `README.md` — the `![version](...)` badge and the `Pre-1.0 (`x.y.z`)` status line, when the README carries these

Adapt the file list to the repo's actual contents — do not invent files that do not exist.

## Commit convention

Use the [conventional-commit](../conventional-commit/SKILL.md) utility skill for the message format. The version bump is **its own commit**, separate from the feature commit, with subject `chore: bump version to X.Y.Z`. Order: feature commit first (`feat: ...` / `fix: ...`), bump commit second. For user changes, the same triple applies.

A local commit does **not** authorize push, merge, publish, or any other external action. Pushing or publishing requires explicit user authorization.
