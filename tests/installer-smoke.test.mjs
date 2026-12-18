import test from "node:test"
import assert from "node:assert/strict"
import { mkdtemp, rm, readFile, access, mkdir, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..")
const install = path.join(repoRoot, "install.mjs")

const CLIENTS = ["claude", "codex", "gemini", "cursor", "kilo"]

async function runInstaller(cwd, client) {
  try {
    const out = execFileSync("node", [install, "--client", client], { cwd, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] })
    return { code: 0, out, err: "" }
  } catch (e) {
    return { code: e.status ?? 1, out: e.stdout ?? "", err: e.stderr ?? String(e.message) }
  }
}

async function expectFile(p) { await access(p) }

// REQ-007 AC-007-1: expected file tree per client
test("REQ-007 AC-007-1: installer produces expected files per client", async () => {
  for (const client of CLIENTS) {
    const dir = await mkdtemp(path.join(tmpdir(), `tw-inst-${client}-`))
    try {
      const r = await runInstaller(dir, client)
      assert.equal(r.code, 0, `${client}: ${r.err || r.out}`)
      if (client === "claude") {
        await expectFile(path.join(dir, ".claude", "commands", "tw.md"))
        await expectFile(path.join(dir, ".claude", "skills", "teamwork", "SKILL.md"))
      } else if (client === "codex") {
        const agents = await readFile(path.join(dir, "AGENTS.md"), "utf8")
        assert.match(agents, /teamwork:begin/)
        await expectFile(path.join(dir, ".codex", "skills", "teamwork", "SKILL.md"))
        await expectFile(path.join(dir, ".codex", "agents", "teamwork-worker.toml"))
        await expectFile(path.join(dir, ".codex", "agents", "repo-orchestrator.toml"))
      } else if (client === "gemini") {
        const gem = await readFile(path.join(dir, "GEMINI.md"), "utf8")
        assert.match(gem, /teamwork:begin/)
        await expectFile(path.join(dir, ".gemini", "skills", "teamwork", "SKILL.md"))
      } else if (client === "cursor") {
        await expectFile(path.join(dir, ".cursor", "rules", "teamwork.md"))
        await expectFile(path.join(dir, ".cursor", "skills", "teamwork", "SKILL.md"))
      } else if (client === "kilo") {
        const plugin = await readFile(path.join(dir, ".kilo", "plugin", "teamwork.ts"), "utf8")
        assert.match(plugin, /teamwork/)
      }
    } finally { await rm(dir, { recursive: true, force: true }) }
  }
})

// REQ-007 AC-007-2: re-running updates markers in place without duplication
test("REQ-007 AC-007-2: re-install updates markers in place without duplication", async () => {
  for (const client of ["codex", "gemini"]) {
    const dir = await mkdtemp(path.join(tmpdir(), `tw-inst-${client}-rerun-`))
    try {
      await runInstaller(dir, client)
      await runInstaller(dir, client)
      const content = await readFile(path.join(dir, client === "codex" ? "AGENTS.md" : "GEMINI.md"), "utf8")
      assert.equal(content.split("<!-- teamwork:begin -->").length - 1, 1, `${client}: markers duplicated`)
    } finally { await rm(dir, { recursive: true, force: true }) }
  }
})

// REQ-007 AC-007-3: Cursor no-clobber behavior preserved
test("REQ-007 AC-007-3: Cursor refuses to overwrite an existing rules file", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "tw-inst-cursor-clobber-"))
  try {
    const rules = path.join(dir, ".cursor", "rules", "teamwork.md")
    await mkdir(path.dirname(rules), { recursive: true })
    await import("node:fs/promises").then((m) => m.writeFile(rules, "user content\n"))
    const r = await runInstaller(dir, "cursor")
    assert.notEqual(r.code, 0, "installer must refuse to overwrite existing rules file")
    const content = await readFile(rules, "utf8")
    assert.equal(content, "user content\n")
  } finally { await rm(dir, { recursive: true, force: true }) }
})

// REQ-007 AC-007-5: installer failure exits loudly
test("REQ-007 AC-007-5: unknown client fails with usage error", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "tw-inst-unknown-"))
  try {
    const r = await runInstaller(dir, "notaclient")
    assert.notEqual(r.code, 0)
    assert.match(r.err, /Usage: node install\.mjs/)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

// REQ-007 AC-007-4: OpenCode native path is unverified — documented, not claimed
test("REQ-007 AC-007-4: OpenCode plugin load path is documented unverified", async () => {
  const src = await readFile(path.join(repoRoot, "src", "index.ts"), "utf8")
  assert.match(src, /export default/)
  // Live OpenCode load-path verification requires a running OpenCode runtime;
  // it is explicitly not claimed by this suite.
})

// REQ-007 cursor: fresh install writes a marker-wrapped block; re-run updates in place and preserves surrounding user content
test("REQ-007: Cursor rules file is idempotent and preserves surrounding content", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "tw-inst-cursor-"))
  try {
    const first = await runInstaller(dir, "cursor")
    assert.equal(first.code, 0, first.err)
    const rules = path.join(dir, ".cursor", "rules", "teamwork.md")
    const fresh = await readFile(rules, "utf8")
    assert.match(fresh, /<!-- teamwork:begin -->/)
    assert.match(fresh, /<!-- teamwork:end -->/)

    // Simulate surrounding user content around the block, then re-run
    await writeFile(rules, "# header\n\n" + fresh.trim() + "\n\n# footer\n")
    const before = await readFile(rules, "utf8")
    const rerun = await runInstaller(dir, "cursor")
    assert.equal(rerun.code, 0, rerun.err)
    const after = await readFile(rules, "utf8")
    assert.match(after, /# header/)
    assert.match(after, /# footer/)
    assert.equal(after.split("<!-- teamwork:begin -->").length - 1, 1, "markers duplicated")
    assert.equal(after.split("## teamwork").length - 1, 1, "teamwork section duplicated")
  } finally { await rm(dir, { recursive: true, force: true }) }
})

// REQ-007: existing unmarked cursor file refuses to be overwritten (no-clobber preserved)
test("REQ-007: existing unmarked Cursor rules file is refused and unchanged", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "tw-inst-cursor-"))
  try {
    const rules = path.join(dir, ".cursor", "rules", "teamwork.md")
    await mkdir(path.dirname(rules), { recursive: true })
    await writeFile(rules, "# user content\n\nnot installer-owned\n")
    const before = await readFile(rules, "utf8")
    const r = await runInstaller(dir, "cursor")
    assert.notEqual(r.code, 0)
    const after = await readFile(rules, "utf8")
    assert.equal(after, before)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

// REQ-007: invalid marker block (end before begin) is treated as unmarked — refused, unchanged
test("REQ-007: invalid cursor marker block is refused and unchanged", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "tw-inst-cursor-"))
  try {
    const rules = path.join(dir, ".cursor", "rules", "teamwork.md")
    await mkdir(path.dirname(rules), { recursive: true })
    await writeFile(rules, "<!-- teamwork:end -->\nbroken\n<!-- teamwork:begin -->\n")
    const before = await readFile(rules, "utf8")
    const r = await runInstaller(dir, "cursor")
    assert.notEqual(r.code, 0)
    assert.equal(await readFile(rules, "utf8"), before)
  } finally { await rm(dir, { recursive: true, force: true }) }
})
