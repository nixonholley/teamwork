---
name: conventional-branch
description: "Name git branches following the Conventional Branch 1.1.0 spec; use when creating or naming a feature, bugfix, hotfix, release, or chore branch."
---

# Conventional Branch

Conventional Branch standardizes how branches are named so intent is visible from the name alone. A branch name has two parts: a **type** (the prefix) and a **description** (kebab-case, optionally carrying a dot for a version).

## Format

`<type>/<description>` — e.g. `feature/user-auth`, `release/v1.2.0`.

Purpose prefixes:

| Type | Alias | Use for |
|---|---|---|
| `feature/` | `feat/` | New functionality |
| `bugfix/` | `fix/` | Non-urgent bug fixes |
| `hotfix/` | — | Urgent production fixes |
| `release/` | — | Cutting a release |
| `chore/` | — | Maintenance, tooling, dependencies |

Trunk branches (`main`, `master`, `develop`) carry no prefix.

## Naming rules (strict)

- Description: lowercase `a-z` + `0-9` only (no uppercase, underscores, spaces, or special characters).
- Use hyphens and dots as separators; no consecutive hyphens or dots; no hyphen-dot adjacency (`-.` or `.-`).
- No leading or trailing hyphens or dots.
- Dots are typically for version numbers (`release/v1.2.0`).

## Ticket habit

When a ticket exists, include its number in the kebab-case description — e.g. `PROJ-123` → `feature/proj-123-user-auth`.

## Examples

Valid:
- `feature/proj-123-user-auth`
- `bugfix/login-500-error`
- `hotfix/checkout-crash`
- `release/v1.2.0`
- `chore/update-deps`

Invalid:
- `Feature/UserAuth` — uppercase, no hyphen
- `feature/user_auth` — underscore
- `feature/-user-auth-` — leading/trailing hyphen
- `feature/user--auth` — consecutive hyphens
- `release/v1..2` — consecutive dots
- `feature/user auth` — spaces

## Workflow

1. Gather the type and description (with ticket number if any).
2. Validate the name against the rules above.
3. Detect the base branch — prefer remote origin/HEAD:

   ```bash
   git symbolic-ref --short refs/remotes/origin/HEAD | sed 's|^origin/||'
   ```

   If that fails, fall back to `develop`, then `main`, then `master` via `git show-ref --verify --quiet refs/heads/<name>`.
4. Create the branch:

   ```bash
   git checkout <base> && git checkout -b <type>/<description>
   ```
5. Confirm: print the branch name, the current branch (`git branch --show-current`), and remind the user to push when ready.

Built on the Conventional Branch 1.1.0 spec — https://conventionalbranch.org/
