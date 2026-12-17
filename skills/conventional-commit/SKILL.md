---
name: conventional-commit
description: "Write commit messages following the Conventional Commits 1.0.0 spec; use before any git commit."
---

# Conventional Commit

Conventional Commits standardizes how commits are written so intent is visible from the subject alone. A commit message has a **type** (with an optional scope and breaking-change marker), a short **description**, and an optional **body** and **footers**.

## Format

```text
<type>[optional scope][!]: <description>

[optional body]

[optional footers]
```

- Types: `feat` — new feature; `fix` — bug fix; `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert` — everything else. Follow repository conventions for anything not listed.
- Scope: optional, short noun naming the section of the codebase — e.g. `feat(auth):`.
- The colon and following space are required. Description: short, imperative summary, no trailing period.
- Breaking change: `!` immediately before the colon, or an uppercase `BREAKING CHANGE: ` footer explaining the incompatibility (`BREAKING-CHANGE` is equivalent).
- Body: one blank line after the description; free-form, wraps the why, not the what.
- Footers: `Token: value` trailers (git trailer style, e.g. `Refs: #123`). `BREAKING CHANGE` must be uppercase.
- If a commit covers more than one change type, split it into multiple commits instead.

## Examples

```text
fix(cart): account for item quantities
```

```text
feat(api)!: require pagination for list responses

BREAKING CHANGE: callers must iterate through page tokens.
```

## Workflow

1. Inspect the staged diff (`git status`, `git diff --cached`); decide the type, scope, and whether it is breaking.
2. Draft the message per the format above.
3. Create the commit with `git commit -m "<subject>"`, or `git commit -F <file>` for multiline bodies — never interpolate unchecked text into shell commands.
4. Inspect the resulting commit's hash, message, and diff to verify it contains only the intended contribution.

Built on the Conventional Commits 1.0.0 spec — https://www.conventionalcommits.org/en/v1.0.0/
