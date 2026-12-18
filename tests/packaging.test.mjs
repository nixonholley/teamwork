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
