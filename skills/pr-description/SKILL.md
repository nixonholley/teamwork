---
name: pr-description
description: "Draft concise, structured pull request descriptions from the current branch's git history and diff; use when preparing or updating a PR description, not for generic release notes."
---

# Pull Request Description

Generate a copy-ready PR description grounded only in the repository's commits and diff. Be concise, use plain English, and never invent intent or behavior.

## Gather context

Run these commands from the repository:

```bash
SOURCE_BRANCH="${SOURCE_BRANCH:-$(git branch --show-current)}"
TARGET_BRANCH="${TARGET_BRANCH:-$(git symbolic-ref refs/remotes/origin/HEAD --short 2>/dev/null | sed 's#^origin/##')}"

git log "$TARGET_BRANCH..$SOURCE_BRANCH" --oneline --no-merges
git diff "$TARGET_BRANCH...$SOURCE_BRANCH" --stat
git diff "$TARGET_BRANCH...$SOURCE_BRANCH"
```

If either branch cannot be resolved, ask the user which source and target branches to compare. Inspect changed files and relevant commit messages before writing. If intent is unclear, quote the relevant commit message verbatim.

## Output

By default, write the description to `/tmp/pr.md` and return the same description in chat inside one fenced `markdown` code block. If the user explicitly gives a different output location, use that location instead. Keep the result under 4000 characters and use this template exactly:

```markdown
##### 📌 Background
> 1–2 sentences on **why** this PR exists.

---

##### ⚠️ Breaking Changes

> For **each** breaking change:
> 1. **What** broke (removed/renamed API, changed signature, config change, etc.)
> 2. **Who** is affected
> 3. **Migration required**
>
> If none: "None — this PR is backward-compatible."

---

##### 🗺️ Where to Start

> Start with a risk-first triage, then point reviewers to exact risky spots.
> Use this format for each item:
> - **Risk:** `<state the concrete risk, if any>`
> - **Location:** `<file>:<line>` (or `<file>:<start>-<end>`)
> - **Why review:** what looks wrong / possibly wrong (logic risk, edge case, migration risk, brittle behavior)

1. **Risk:** possible correctness issue in the updated flow — **Location:** `path/to/file.py:120-168` — **Why review:** *possible correctness issue...*
2. **Risk:** possibly unsafe assumption about missing data — **Location:** `path/to/other.py:44` — **Why review:** *possibly unsafe assumption...*

---

##### 🔄 Changes

| Area / Module | What Changed |
|---------------|--------------|
| ...           | ...          |

---

##### 🆕 New Dependencies

| Dependency | Version | Why Added |
|------------|---------|-----------|

> "None" if no changes.

---

##### 🤖 Generation Note

> This PR description was AI-generated from git history/diff and then reviewed/edited by the author.
```

## Quality rules

- Ground every statement in the actual diff; do not hallucinate.
- Always include every section, including **Generation Note**.
- In **Where to Start**, include `Risk`, `Location`, and a concrete wrong/possibly-wrong reason for every review risk. Do not use numeric risk scores.
- Report breaking changes only when supported by the diff; otherwise use the exact backward-compatible sentence above.
