import test from "node:test"
import assert from "node:assert/strict"
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { loadState } from "../src/state.mjs"

async function fixtureDir(content) {
  const dir = await mkdtemp(path.join(tmpdir(), "tw-state-"))
  if (content !== null) {
    await mkdir(path.join(dir, ".teamwork"), { recursive: true })
    await writeFile(path.join(dir, ".teamwork", "state.md"), content)
  }
  return dir
}

// REQ-001 AC-001-3: missing state -> found:false
test("REQ-001 AC-001-3: missing state file reports not found", async () => {
  const dir = await fixtureDir(null)
  try {
    const s = await loadState(dir)
    assert.equal(s.found, false)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

// REQ-001/REQ-003: legacy narrative-only state is labeled and not treated as passing
test("REQ-003 AC-003-2: legacy state (no fence) is labeled legacy with narrative kept", async () => {
  const dir = await fixtureDir("# Teamwork state\n\n## Current stage\nDevelopment\n")
  try {
    const s = await loadState(dir)
    assert.equal(s.found, true)
    assert.equal(s.legacy, true)
    assert.equal(s.metadata, null)
    assert.ok(s.narrative.includes("Development"))
  } finally { await rm(dir, { recursive: true, force: true }) }
})

// REQ-001 AC-001-4 / REQ-003 AC-003-3: corrupt JSON is a blocker with narrative fallback, no fabricated records
test("REQ-003 AC-003-3: corrupt metadata is a blocker with narrative fallback", async () => {
  const dir = await fixtureDir("# Teamwork state\n\n## Structured metadata\n\n```json\n{ not valid json\n```\n\nbody\n")
  try {
    const s = await loadState(dir)
    assert.equal(s.corrupt, true)
    assert.equal(s.metadata, null)
    assert.ok(s.issues.some((i) => i.includes("corrupt")))
    assert.ok(s.narrative.includes("body"))
  } finally { await rm(dir, { recursive: true, force: true }) }
})

// REQ-003: version other than 1 is an error
test("REQ-003: unsupported metadata version is rejected", async () => {
  const dir = await fixtureDir("## Structured metadata\n\n```json\n{ \"version\": 2 }\n```\n")
  try {
    const s = await loadState(dir)
    assert.equal(s.metadata, null)
    assert.ok(s.issues.some((i) => i.includes("version")))
  } finally { await rm(dir, { recursive: true, force: true }) }
})

// Unknown keys are ignored and reported
test("REQ-001: unknown metadata keys are ignored and reported", async () => {
  const dir = await fixtureDir("## Structured metadata\n\n```json\n{ \"version\": 1, \"mystery\": true }\n```\n")
  try {
    const s = await loadState(dir)
    assert.equal(s.metadata.version, 1)
    assert.ok(s.issues.some((i) => i.includes("mystery")))
  } finally { await rm(dir, { recursive: true, force: true }) }
})
