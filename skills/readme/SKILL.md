---
name: readme
description: "Standardize or regenerate any repository's README.md into a consistent visual format, grounded in that repo's actual contents — badges from package.json, sections from what the repo actually does. Use when a README is missing, stale, inconsistent, or needs to be brought in line with house style."
---

# README standardization

Regenerate a repository's `README.md` into the house visual format, grounded in the repo's actual contents. Do not invent features, numbers, or sections that are not supported by the repository. Drop a section entirely if the repo does not have that substance — never fill a hole with fiction.

## Gather ground truth first

Before writing anything, inspect the repo:

- `package.json` (or equivalent manifest) — name, version, license, description, dependencies, scripts.
- The `skills/` (or similar) directory if the repo registers extensions — count and list them.
- What the code actually does — top-level directories, entry files, README's previous claims.
- Tests — the number/type of tests if a test suite exists.
- Platforms — only claim platforms the repo actually supports (check engines, CI, docs).

Badges are derived, not decorative: version from the manifest, license from the manifest, extension/skill count from a directory listing, tests from the test suite, platforms from what the repo actually targets. If a fact cannot be verified, omit the badge line.

## House format

Use exactly this structure (adjust the repo-specific content, keep the skeleton and separators):

```markdown
<div align="center">

# 🔌 <repo-name>

**<one-line tagline>**

![version](https://img.shields.io/badge/version-X.Y.Z-blue?style=flat-square)
![license](https://img.shields.io/badge/license-MIT-green?style=flat-square)
![skills](https://img.shields.io/badge/skills-N-purple?style=flat-square)
![tests](https://img.shields.io/badge/tests-N%20tests-green?style=flat-square)
![platforms](https://img.shields.io/badge/platforms-macOS%7CLinux-orange?style=flat-square)

</div>

---

<one-paragraph intro to what the repo is>

## ✨ <feature/highlight section>

## 🚀 Install

## 🧭 How it works

<mermaid diagram if the flow is diagram-worthy>

## 📦 Project structure

## ✅ Tests

## ⚠️ Limits

## 🚧 Status

---

<div align="center">
Built for ... one-line closer.
</div>
```

Rules:

- Keep the `<div align="center">` header block, flat-square badges, `---` separators, and the emoji section headers.
- The intro paragraph is plain English: what this repo is, who it is for, and the one thing a reader should take away. 2–4 sentences.
- Include a mermaid diagram under `🧭 How it works` when the flow is genuinely diagram-worthy (flows, pipelines, stage gates); otherwise use a short bulleted list.
- List real project structure (tree or table) — only what exists.
- `✅ Tests` gives the test command(s) and what they cover; omit the section if there is no test suite.
- `⚠️ Limits` and `🚧 Status` state honestly what is known-missing or not production-ready; if none, say so briefly rather than padding.
- Only claim badges/sections the repo supports — if there is no test suite, no tests badge; if there is no skills directory, no skills badge.

## Output

Rewrite or create `README.md` in place. Preserve any user-specific notes or sections that are not duplicates of the standard format by folding them into the appropriate section, and say so in your report. Never reformat an unrelated repo's README as part of an unrelated change — only when asked.
