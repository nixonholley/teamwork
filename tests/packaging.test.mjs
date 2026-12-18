import test from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import path from "node:path"
import { runTw } from "../src/commands.mjs"
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..")

// D10: package ships the requirements doc
test("REQ-007 D10: package files ships the requirements doc", async () => {
  const pkg = JSON.parse(await readFile(path.join(repoRoot, "package.json"), "utf8"))
  assert.ok(pkg.files.includes("src"))
  assert.ok(pkg.files.includes("skills"))
  assert.ok(pkg.files.includes("docs/feature-suite-requirements.md"), "package must ship docs/feature-suite-requirements.md")
})

// D10: trace falls back to the packaged requirements doc when the project has none
test("REQ-003 D10: trace resolves packaged requirements doc for installed consumers", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "tw-pkg-"))
  try {
    await mkdir(path.join(dir, ".teamwork"), { recursive: true })
    await writeFile(path.join(dir, ".teamwork", "state.md"),
      `# Teamwork state\n\n## Structured metadata\n\n\`\`\`json\n${JSON.stringify({ version: 1, objective: "t", baseline: { revision: "r", date: "2026-12-18" }, repos: [], requirements: [{ id: "REQ-001", acceptance: ["AC-001-1"], status: "done" }], gates: [], evidence: [] }, null, 2)}\n\`\`\`\n`)
    const out = await runTw(dir, ["trace", "REQ-001"])
    assert.match(out, /source: packaged/)
    assert.match(out, /AC-001-1/)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

// R5: npm pack dry-run file list smoke check (offline) — the packaged requirements doc is a plugin seed
test("REQ-007 R5: npm pack dry-run ships the requirements doc and package entrypoints", async () => {
  const { execFileSync } = await import("node:child_process")
  const { execFile } = await import("node:child_process")
  const out = await new Promise((resolve) => {
    execFile("npm", ["pack", "--dry-run"], { cwd: repoRoot, encoding: "utf8" }, (err, stdout, stderr) => {
      resolve(`${stdout}\n${stderr}`) // log both streams — npm notice file lists land on stderr
    })
  })
  assert.match(out, /docs\/feature-suite-requirements\.md/)
  assert.match(out, /src\/commands\.mjs/)
  assert.match(out, /package\.json/)
})

// R5: README documents the packaged requirements doc as a plugin seed
test("REQ-007 R5: README marks the packaged requirements doc as a plugin seed", async () => {
  const readme = await readFile(path.join(repoRoot, "README.md"), "utf8")
  assert.match(readme, /plugin seed/)
  assert.match(readme, /remain the consumer's responsibility/)
})
