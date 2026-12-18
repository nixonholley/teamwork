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
    assert.doesNotMatch(out, /gate: PASS/) // never presented as passed with bogus commit
    assert.match(out, /first pending requirement/)
    assert.doesNotMatch(out, /Development gate — scope: REQ-001/)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

// D1/D2 regression: requirement marked done with dirty tree names drift + affected approvals
test("REQ-002 D1/D2: resume names drift and affected approval for done requirement with dirty tree", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "tw-cmd-"))
  try {
    const { execFileSync } = await import("node:child_process")
    const { readFile, writeFile: wf } = await import("node:fs/promises")
    execFileSync("git", ["init", "-q"], { cwd: dir })
    execFileSync("git", ["config", "user.email", "t@t.local"], { cwd: dir })
    execFileSync("git", ["config", "user.name", "t"], { cwd: dir })
    await wf(path.join(dir, "f.txt"), "one")
    execFileSync("git", ["add", "f.txt"], { cwd: dir })
    execFileSync("git", ["commit", "-q", "-m", "one"], { cwd: dir })
    await wf(path.join(dir, "f.txt"), "two") // dirty tree
    const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: dir }).toString().trim()
    await mkdir(path.join(dir, ".teamwork"), { recursive: true })
    await writeFile(path.join(dir, ".teamwork", "state.md"),
      `# Teamwork state\n\n## Current stage\nDevelopment (dirty tree)\n\n## Structured metadata\n\n\`\`\`json\n${JSON.stringify({ version: 1, objective: "t", baseline: { revision: head, date: "2026-12-18" }, repos: [{ path: "repo-a", role: "primary", purpose: "main", dependsOn: [], owns: ["src/**"] }], requirements: [{ id: "REQ-001", acceptance: ["AC-001-1"], status: "done" }], gates: [{ id: "g1", stage: "Development", scope: "REQ-001", baselineRevision: head, approval: "user", date: "2026-12-18", invalidated: null }], evidence: [{ requirement: "REQ-001", command: "npm test", exitCode: 0, result: "pass", timeApprox: "10s", uncommitted: false, commits: [] }] }, null, 2)}\n\`\`\`\n`)
    const out = await runTw(dir, ["resume"])
    assert.match(out, /requirement REQ-001 reported done but working tree has uncommitted work/)
    assert.match(out, /affected approvals for REQ-001: g1/)
    assert.match(out, /evidence for REQ-001 not verified|evidence for REQ-001 claims/)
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
    assert.match(unknown, /unknown REQ-ID/)
    assert.match(unknown, /Usage/)
    const badFmt = await runTw(dir, ["trace", "nope"])
    assert.match(badFmt, /unknown REQ-ID format/)
    // S-gate attribution regression: a gate without an explicit REQ-ID reference is not attributed
    const dir2 = await fixture({
      meta: {
        version: 1, objective: "t", baseline: { revision: "r", date: "2026-12-18" },
        repos: [], requirements: [{ id: "REQ-002", acceptance: ["AC-002-1"], status: "done" }],
        gates: [{ id: "g1", stage: "Development", scope: "all features", baselineRevision: "r", approval: "user", date: "2026-12-18", invalidated: null }],
        evidence: [{ requirement: "REQ-002", command: "npm test", exitCode: 0, result: "pass", timeApprox: "10s", uncommitted: false, commits: [] }],
      },
      reqsDoc: REQS_DOC,
    })
    try {
      const out2 = await runTw(dir2, ["trace", "REQ-002"])
      assert.match(out2, /gate not recorded: no gate record references REQ-002/)
      assert.match(out2, /Trace: INCOMPLETE/)
    } finally { await rm(dir2, { recursive: true, force: true }) }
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

// D8/D9/D11: dashboard aggregates evidence gaps and blockers clearly; recomputed validation never trusts recorded status
test("REQ-001 D8/D9/D11: status aggregates evidence gaps/blockers and shows current stage + ownership", async () => {
  const dir = await fixture({
    narrative: "# Teamwork state\n\n## Current stage\nDevelopment — in progress\n\n## Next handoff\nSoftware Developer: correct the feature-suite bugs\n",
    meta: {
      version: 1, objective: "t", baseline: { revision: "r", date: "2026-12-18" },
      repos: [{ path: "repo-a", role: "primary", purpose: "main", dependsOn: [], owns: ["src/**", "tests/**"] }],
      requirements: [{ id: "REQ-001", acceptance: ["AC-001-1"], status: "in-progress" }],
      gates: [{ id: "g1", stage: "Development", scope: "REQ-001", baselineRevision: "r", approval: "user", date: "2026-12-18", invalidated: null }],
      evidence: [{ requirement: "REQ-001", command: "npm test", exitCode: 0, result: "pass", timeApprox: "10s", uncommitted: false, commits: ["deadbeef"], validation: { status: "pass", issues: [] } }],
    },
  })
  try {
    const out = await runTw(dir, ["status"])
    assert.match(out, /Current stage: Development — in progress/)
    assert.match(out, /repo-a — role: primary/)
    assert.match(out, /owns: src\/\*\*, tests\/\*\*/)
    // Recorded validation says pass, but bogus commit + missing git must never pass
    assert.match(out, /Gaps and blockers/)
    assert.match(out, /gate: FLAGGED|gate: BLOCKED/)
    assert.doesNotMatch(out, /gate: PASS/)
    assert.match(out, /Next approval required:/)
    assert.match(out, /REQ-001/)
    assert.match(out, /First pending|first pending/)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

// R1: status adds a gap line per declared requirement with no evidence record
test("REQ-001 R1: status flags every declared requirement missing evidence, not 'No evidence gaps'", async () => {
  const dir = await fixture({
    meta: {
      version: 1, objective: "t", baseline: { revision: "r", date: "2026-12-18" },
      repos: [],
      requirements: [
        { id: "REQ-001", acceptance: ["AC-001-1"], status: "planned" },
        { id: "REQ-002", acceptance: ["AC-002-1"], status: "done" },
      ],
      gates: [],
      evidence: [{ requirement: "REQ-002", command: "npm test", exitCode: 0, result: "pass", timeApprox: "1s", uncommitted: false, commits: [] }],
    },
  })
  try {
    const out = await runTw(dir, ["status"])
    assert.match(out, /REQ-001: no evidence record/)
    assert.match(out, /no evidence record — REQ-001/)
    assert.doesNotMatch(out, /No evidence gaps or blockers/)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

// R7: all-done status branch never labels an old approved gate as next approval
test("REQ-001 R7: all-done status reports completion, not an old gate as next", async () => {
  const dir = await fixture({
    meta: {
      version: 1, objective: "t", baseline: { revision: "r", date: "2026-12-18" },
      repos: [],
      requirements: [{ id: "REQ-001", acceptance: ["AC-001-1"], status: "done" }],
      gates: [{ id: "g1", stage: "Development", scope: "REQ-001", baselineRevision: "r", approval: "user", date: "2026-12-18", invalidated: null }],
      evidence: [{ requirement: "REQ-001", command: "npm test", exitCode: 0, result: "pass", timeApprox: "1s", uncommitted: false, commits: [] }],
    },
  })
  try {
    const out = await runTw(dir, ["status"])
    assert.match(out, /All requirements marked done/)
    assert.doesNotMatch(out, /Development gate — scope: REQ-001/)
    assert.doesNotMatch(out, /first pending requirement/)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

// R2: trace marks scope-matched gates with invalidated or blocked/flagged validation as invalid coverage
test("REQ-003 R2: invalidated or blocked/flagged gate fails trace verdict", async () => {
  for (const gate of [
    { id: "g1", stage: "Development", scope: "REQ-001", baselineRevision: "r", approval: "user", date: "2026-12-18", invalidated: { reason: "rollback" } },
    { id: "g2", stage: "Development", scope: "REQ-001", baselineRevision: "r", approval: "user", date: "2026-12-18", invalidated: null, validationResult: "blocked" },
    { id: "g3", stage: "Development", scope: "REQ-001", baselineRevision: "r", approval: "user", date: "2026-12-18", invalidated: null, validationResult: "flagged" },
  ]) {
    const dir = await fixture({
      meta: {
        version: 1, objective: "t", baseline: { revision: "r", date: "2026-12-18" },
        repos: [], requirements: [{ id: "REQ-001", acceptance: ["AC-001-1"], status: "done" }],
        gates: [gate],
        evidence: [{ requirement: "REQ-001", command: "npm test", exitCode: 0, result: "pass", timeApprox: "1s", uncommitted: false, commits: [] }],
      },
      reqsDoc: REQS_DOC,
    })
    try {
      const out = await runTw(dir, ["trace", "REQ-001"])
      assert.match(out, /gate not valid/)
      assert.match(out, /INCOMPLETE/)
      assert.doesNotMatch(out, /approved user 2026-12-18/)
    } finally { await rm(dir, { recursive: true, force: true }) }
  }
})

// R3: resume brief distinguishes recorded evidence from next-worker requirement; no old gate as next
test("REQ-002 R3: resume brief separates recorded evidence from next-worker production", async () => {
  const dir = await fixture({
    narrative: "# Teamwork state\n\n## Next handoff\nSoftware Developer: fix the real bugs\n",
    meta: {
      version: 1, objective: "t", baseline: { revision: "r", date: "2026-12-18" },
      repos: [],
      requirements: [{ id: "REQ-001", acceptance: ["AC-001-1"], status: "done" }],
      gates: [{ id: "g1", stage: "Development", scope: "REQ-001", baselineRevision: "r", approval: "user", date: "2026-12-18", invalidated: null }],
      evidence: [{ requirement: "REQ-001", command: "npm test", exitCode: 0, result: "pass", timeApprox: "1s", uncommitted: false, commits: [] }],
    },
  })
  try {
    const out = await runTw(dir, ["resume"])
    assert.match(out, /Recorded evidence/)
    assert.match(out, /Next worker must produce new evidence/)
    assert.match(out, /historical, not next/)
    assert.doesNotMatch(out, /Required evidence: command, exit code, result, timeApprox, commits \(verified\), uncommitted work \(claim \+ actual\) — NONE recorded/)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

// Legacy narrative output: status prints the full narrative and bullet-style Stage/Next handoff fields
test("REQ-001 legacy: status prints narrative and bullet-style Stage/Next handoff fields", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "tw-cmd-"))
  try {
    await mkdir(path.join(dir, ".teamwork"), { recursive: true })
    await writeFile(path.join(dir, ".teamwork", "state.md"),
      `# Teamwork state\n\n## Objective: fixture\n- Stage: Development (Design approved)\n- Next handoff: Software Developer regresses legacy output\n`)
    const out = await runTw(dir, ["status"])
    assert.match(out, /LEGACY/)
    assert.match(out, /Stage: Development \(Design approved\)/)
    assert.match(out, /Next handoff: Software Developer regresses legacy output/)
    assert.match(out, /## Objective: fixture/)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

// Legacy narrative output: "## Current stage"/"## Next handoff" sections are used when bullets are absent
test("REQ-001 legacy: section headings take precedence when present", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "tw-cmd-"))
  try {
    await mkdir(path.join(dir, ".teamwork"), { recursive: true })
    await writeFile(path.join(dir, ".teamwork", "state.md"),
      `# Teamwork state\n\n## Current stage\nDevelopment — section heading\n\n## Next handoff\nSoftware Developer section handoff\n`)
    const out = await runTw(dir, ["status"])
    assert.match(out, /Stage: Development — section heading/)
    assert.match(out, /Next handoff: Software Developer section handoff/)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

// Legacy narrative output: absent fields are not invented
test("REQ-001 legacy: absent stage/next handoff are omitted, never invented", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "tw-cmd-"))
  try {
    await mkdir(path.join(dir, ".teamwork"), { recursive: true })
    await writeFile(path.join(dir, ".teamwork", "state.md"), "# Teamwork state\n\nno fields here\n")
    const out = await runTw(dir, ["status"])
    assert.match(out, /LEGACY/)
    assert.doesNotMatch(out, /Stage:/)
    assert.doesNotMatch(out, /Next handoff:/)
    assert.match(out, /no fields here/)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

// REQ-002 dedup: same evidence is not reported twice in drift output
test("REQ-002: resume reports a done requirement's evidence exactly once", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "tw-cmd-"))
  try {
    const { execFileSync } = await import("node:child_process")
    const { readFile: rf, writeFile: wf } = await import("node:fs/promises")
    execFileSync("git", ["init", "-q"], { cwd: dir })
    execFileSync("git", ["config", "user.email", "t@t.local"], { cwd: dir })
    execFileSync("git", ["config", "user.name", "t"], { cwd: dir })
    await wf(path.join(dir, "f.txt"), "one")
    execFileSync("git", ["add", "f.txt"], { cwd: dir })
    execFileSync("git", ["commit", "-q", "-m", "one"], { cwd: dir })
    const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: dir }).toString().trim()
    await wf(path.join(dir, "f.txt"), "two") // dirty tree
    await mkdir(path.join(dir, ".teamwork"), { recursive: true })
    await writeFile(path.join(dir, ".teamwork", "state.md"),
      `# Teamwork state\n\n## Structured metadata\n\n\`\`\`json\n${JSON.stringify({ version: 1, objective: "t", baseline: { revision: head, date: "2026-12-18" }, repos: [], requirements: [{ id: "REQ-001", acceptance: ["AC-001-1"], status: "done" }], gates: [{ id: "g1", stage: "Development", scope: "REQ-001", baselineRevision: head, approval: "user", date: "2026-12-18", invalidated: null }], evidence: [{ requirement: "REQ-001", command: "npm test", exitCode: 0, result: "pass", timeApprox: "10s", uncommitted: false, commits: [] }] }, null, 2)}\n\`\`\`\n`)
    const out = await runTw(dir, ["resume"])
    const uncommittedHits = out.split("claims uncommitted=false").length - 1
    assert.equal(uncommittedHits, 1, "evidence drift reported exactly once")
    assert.match(out, /affected approvals for REQ-001: g1/)
    assert.match(out, /FLAGGED/)
    // Affected approvals must not appear before the FLAGGED drift report
    assert.ok(out.indexOf("FLAGGED") < out.indexOf("affected approvals for REQ-001"), "affected approvals live inside the drift report")
  } finally { await rm(dir, { recursive: true, force: true }) }
})
