import test from "node:test"
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { gitDiff, gitStatus } from "../src/git.mjs"

// REQ-002 R6: gitDiff excludes .teamwork/ paths even when state.md is tracked
test("REQ-002 R6: gitDiff excludes tracked .teamwork/state.md", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "tw-diff-"))
  try {
    execFileSync("git", ["init", "-q"], { cwd: dir })
    execFileSync("git", ["config", "user.email", "t@t.local"], { cwd: dir })
    execFileSync("git", ["config", "user.name", "t"], { cwd: dir })
    await mkdir(path.join(dir, ".teamwork"), { recursive: true })
    await writeFile(path.join(dir, ".teamwork", "state.md"), "state v1\n")
    await writeFile(path.join(dir, "f.txt"), "one\n")
    execFileSync("git", ["add", "."], { cwd: dir })
    execFileSync("git", ["commit", "-q", "-m", "init"], { cwd: dir })

    await writeFile(path.join(dir, ".teamwork", "state.md"), "state v2 changed\n")
    await writeFile(path.join(dir, "f.txt"), "two\n")
    const diffStat = await gitDiff(dir)
    assert.match(diffStat, /f\.txt/)
    assert.doesNotMatch(diffStat, /\.teamwork/)

    const status = await gitStatus(dir)
    assert.ok(status.ok)
    assert.ok(status.files.includes("f.txt"))
    assert.ok(!status.files.some((f) => f.startsWith(".teamwork")))
  } finally { await rm(dir, { recursive: true, force: true }) }
})
