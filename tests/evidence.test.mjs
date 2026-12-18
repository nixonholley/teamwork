import test from "node:test"
import assert from "node:assert/strict"
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { execFileSync } from "node:child_process"
import { validateHandoff, formatGate, verifyEvidence } from "../src/evidence.mjs"

const valid = { command: "npm test", exitCode: 0, result: "pass", timeApprox: "30s", uncommitted: false, commits: [] }

// REQ-004 AC-004-1: missing exit code or result -> BLOCKED
test("REQ-004 AC-004-1: missing exit code produces BLOCKED", () => {
  const r = validateHandoff({ command: "npm test", result: "pass", timeApprox: "30s", uncommitted: false })
  assert.equal(r.status, "blocked")
  assert.ok(r.issues.some((i) => i.includes("exitCode")))
})

test("REQ-004 AC-004-1: missing result produces BLOCKED", () => {
  const r = validateHandoff({ command: "npm test", exitCode: 0, timeApprox: "30s", uncommitted: false })
  assert.equal(r.status, "blocked")
})

// REQ-004 AC-004-2: unknown commit hash fails validation
test("REQ-004 AC-004-2: unknown commit hash fails validation", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "tw-ev-"))
  try {
    execFileSync("git", ["init", "-q"], { cwd: dir })
    execFileSync("git", ["config", "user.email", "t@t.local"], { cwd: dir })
    execFileSync("git", ["config", "user.name", "t"], { cwd: dir })
    await writeFile(path.join(dir, "f.txt"), "x")
    execFileSync("git", ["add", "f.txt"], { cwd: dir })
    execFileSync("git", ["commit", "-q", "-m", "init"], { cwd: dir })
    const real = execFileSync("git", ["rev-parse", "HEAD"], { cwd: dir }).toString().trim()
    const bad = await verifyEvidence(dir, { ...valid, commits: [real, "deadbeefdeadbeefdeadbeefdeadbeefdeadbeef"] })
    assert.equal(bad.status, "blocked")
    assert.ok(bad.issues.some((i) => i.includes("unknown commit hash")))
    const good = await verifyEvidence(dir, { ...valid, commits: [real] })
    assert.equal(good.status, "pass")
  } finally { await rm(dir, { recursive: true, force: true }) }
})

// REQ-004 AC-004-4: override missing who/when/why blocks; complete override is recorded
test("REQ-004 AC-004-4: override must carry who/when/why", () => {
  const r = validateHandoff({ ...valid, exitCode: 1, result: "fail", validation: { status: "blocked", issues: ["x"], override: { who: "coordinator", when: "", why: "" } } })
  assert.equal(r.status, "blocked")
  assert.ok(r.issues.some((i) => i.includes("override")))
  const ok = validateHandoff({ ...valid, validation: { status: "pass", issues: [], override: { who: "coordinator", when: "2026-12-18", why: "user approved" } } })
  assert.equal(ok.status, "pass")
  assert.ok(formatGate(ok).includes("override recorded"))
})

// Mismatched uncommitted claims flag, not block
test("REQ-004: uncommitted mismatch flags the gate", () => {
  const r = validateHandoff({ ...valid, uncommitted: false }, { actualUncommitted: true })
  assert.equal(r.status, "flagged")
})
