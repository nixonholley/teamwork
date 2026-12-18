import test from "node:test"
import assert from "node:assert/strict"
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { runTw } from "../src/commands.mjs"

async function fixture({ meta = null, narrative = "# Teamwork state\n\n## Current stage\nDevelopment\n", reqsDoc = null } = {}) {
  const dir = await mkdtemp(path.join(tmpdir(), "tw-cmd-"))
  await mkdir(path.join(dir, ".teamwork"), { recursive: true })
  await writeFile(path.join(dir, ".teamwork", "state.md"), narrative + (meta ? `\n## Structured metadata\n\n\`\`\`json\n${JSON.stringify(meta, null, 2)}\n\`\`\`\n` : ""))
  if (reqsDoc) {
    await mkdir(path.join(dir, "docs"), { recursive: true })
    await writeFile(path.join(dir, "docs", "feature-suite-requirements.md"), reqsDoc)
  }
  return dir
}

const REQS_DOC = `# Requirements\n\n## REQ-001 — foo\n\nAcceptance criteria:\n\n- AC-001-1: something\n- AC-001-2: something else\n\n## REQ-002 — bar\n\n- AC-002-1: another\n`

// REQ-001 AC-001-3: missing state
test("REQ-001 AC-001-3: status on missing state prints explicit no-state output", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "tw-cmd-"))
  try {
    const out = await runTw(dir, ["status"])
    assert.match(out, /No \.teamwork\/state\.md found/)
    assert.match(out, /Next step:/)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

// REQ-001 AC-001-1/4: clean state dashboard
test("REQ-001 AC-001-1/AC-001-4: status dashboard names repos and never claims gate passed with incomplete evidence", async () => {
  const dir = await fixture({
    meta: {
      version: 1, objective: "test-suite", baseline: { revision: "abc123", date: "2026-12-18" },
      repos: [{ path: "repo-a", role: "primary", purpose: "main", dependsOn: [], owns: ["src/**"] }],
      requirements: [{ id: "REQ-001", acceptance: ["AC-001-1"], status: "planned" }],
      gates: [{ id: "g1", stage: "Development", scope: "REQ-001", baselineRevision: "abc123", approval: "user", date: "2026-12-18", invalidated: null }],
      evidence: [{ requirement: "REQ-001", command: "npm test", exitCode: 0, result: "pass", timeApprox: "30s", uncommitted: false, commits: ["deadbeef"] }],
    },
  })
  try {
    const out = await runTw(dir, ["status"])
    assert.match(out, /repo-a/)
    assert.match(out, /REQ-001/)
    assert.match(out, /gate: BLOCKED/) // unknown commit hash — never presented as passed
    assert.doesNotMatch(out, /gate: PASS/)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

// REQ-002 AC-002-3: missing state stops reconciliation
test("REQ-002 AC-002-3: resume on missing state stops and is explicit", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "tw-cmd-"))
  try {
    const out = await runTw(dir, ["resume"])
    assert.match(out, /reconciliation stops/)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

// REQ-006 AC-006-1/2/4: history entries and invalidated markers, no invented dates
test("REQ-006 AC-006-1/2/4: history lists N gate records chronologically with invalidation reasons", async () => {
  const dir = await fixture({
    meta: {
      version: 1, objective: "t", baseline: { revision: "r1", date: "2026-12-01" },
      repos: [], requirements: [],
      gates: [
        { id: "g2", stage: "Testing", scope: "REQ-001", baselineRevision: "r1", approval: "user", date: "2026-12-10", invalidated: { reason: "rollback", date: "2026-12-11" } },
        { id: "g1", stage: "Requirements", scope: "REQ-001", baselineRevision: "r0", approval: "user", date: "2026-12-01", invalidated: null },
      ],
      evidence: [],
    },
  })
  try {
    const out = await runTw(dir, ["history"])
    assert.match(out, /2 gate record\(s\)/)
    assert.ok(out.indexOf("g1") < out.indexOf("g2")) // chronological
    assert.match(out, /INVALIDATED \(reason: rollback/)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

// REQ-003 AC-003-1/2/3: trace coverage gaps
test("REQ-003 AC-003-1/2/3: trace reports missing evidence and tests without passing", async () => {
  const dir = await fixture({
    meta: {
      version: 1, objective: "t", baseline: { revision: "r", date: "2026-12-18" },
      repos: [], requirements: [{ id: "REQ-001", acceptance: ["AC-001-1"], status: "in-progress" }],
      gates: [{ id: "g1", stage: "Development", scope: "REQ-001", baselineRevision: "r", approval: "user", date: "2026-12-18", invalidated: null }],
      evidence: [],
    },
    reqsDoc: REQS_DOC,
  })
  try {
    const out = await runTw(dir, ["trace", "REQ-001"])
    assert.match(out, /test missing/)
    assert.match(out, /evidence missing/)
    assert.match(out, /INCOMPLETE/)
    const unknown = await runTw(dir, ["trace", "REQ-999"])
    assert.match(unknown, /requirement not declared/)
    const badFmt = await runTw(dir, ["trace", "nope"])
    assert.match(badFmt, /unknown REQ-ID format/)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

// Unknown subcommand -> explicit usage error
test("REQ-001: unknown subcommand errors with usage", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "tw-cmd-"))
  try {
    const out = await runTw(dir, ["frobnicate"])
    assert.match(out, /unknown subcommand/)
    assert.match(out, /Usage: \/tw/)
  } finally { await rm(dir, { recursive: true, force: true }) }
})
