# Local commits for code contributions

## Applicability and timing

This policy applies to the coordinator and all ten roles, delegated or independently invoked, whenever they add, modify, or remove code in a Git repository. Include relevant tests, scripts, and configuration in the contribution. Make a local commit for each coherent completed change after appropriate verification and before handing it off as complete. Read-only reviews need no commit; do not create empty commits. A later explicit user instruction such as “leave this uncommitted” overrides this default and belongs in the handoff.

Before any local commit, decide the semver bump size for the completed change and apply it — see [skills/versioning/SKILL.md](../../versioning/SKILL.md) for the decision rule (fix = patch, feature = minor, breaking = major). The bump is its own commit — subject `chore: bump version to X.Y.Z` — separate from the feature commit, which comes first.

## Message format

Follow [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/#specification):

```text
<type>[optional scope][!]: <description>

[optional body]

[optional footers]
```

Use `feat` for new features and `fix` for bug fixes. Other types, such as `test`, `refactor`, `perf`, `build`, `ci`, `docs`, or `chore`, are allowed; follow compatible repository conventions. Scope is optional and names a code area in parentheses. The colon and following space are required; add a concise description of the change.

Separate a body or footer section with a blank line. Footer tokens use hyphens instead of spaces, except `BREAKING CHANGE`; separators are `: ` or ` #`. Mark breaking changes with `!` immediately before the colon or an uppercase `BREAKING CHANGE: ` footer explaining the incompatibility. `BREAKING-CHANGE` is equivalent. When using only `!`, explain the breaking change in the description. Prefer consistent lowercase types/scopes as a local default, not a specification requirement.

Examples:

```text
fix(cart): account for item quantities
```

```text
feat(api)!: require pagination for list responses

BREAKING CHANGE: callers must iterate through page tokens.
```

## Ownership and Git operations

1. Confirm the intended Git repository and worktree. In multi-repo projects, commit in the repo the changes belong to — never from another repo or by combining commits across repos. Each repo has its own exclusive staging/commit slot; in multi-repo mode the repo orchestrator grants and holds that slot within its repo. Inspect status and existing staged/unstaged changes before edits so the contribution can be distinguished from user or other-agent work. If the target is not a repository, report that committing is blocked; do not initialize Git or commit into an incidental ancestor repository without direction.
2. Before staging, run appropriate checks and review the intended diff. In a shared worktree, acquire the exclusive staging/commit slot granted by the coordinator (single-repo) or the repo orchestrator (multi-repo); independent worktrees have separate indexes. Avoid modifying another worker's files. If concurrent edits make the intended contribution ambiguous, resolve ownership first.
3. Stage only owned changes using explicit paths or carefully selected hunks. Do not use blanket staging or commit-all operations. Inspect the complete staged diff before committing. If unrelated changes are already staged, preserve them and coordinate with their owner; do not unstage, stash, discard, or include them merely to finish your commit. Mixed user and agent edits in one file require safe hunk separation or a resolved ownership decision.
4. Use the configured Git identity and normal hooks/signing settings. If identity, hooks, signing, permissions, or conflicts block the commit, preserve the changes and report the cause. Do not fabricate an identity, disable hooks, or claim success. Do not amend or rewrite existing history without explicit authorization.
5. Create the local commit with a conforming message. Inspect the resulting commit's hash, message, and diff, plus remaining worktree status, to verify its contents. Report actual checks and any uncommitted remainder. A local commit does not authorize pushing, merging, publishing, or a lifecycle stage transition.

For multiline messages, use a message file with `git commit -F` or a safely structured tool argument. Do not interpolate unchecked text into shell commands. Keep `.teamwork/state.md` out of code commits unless explicitly requested.
