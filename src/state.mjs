// Read-only locator/parser for .teamwork/state.md.
// Returns narrative, metadata, legacy/corrupt status, and issues. Never writes state.
import { readFile } from "node:fs/promises"
import path from "node:path"

export const VALID_RESULTS = ["pass", "fail", "skipped"]
const KNOWN_KEYS = new Set(["version", "objective", "baseline", "repos", "requirements", "gates", "evidence"])

export function parseMetadataFence(markdown) {
  // "## Structured metadata" then the first fenced JSON block beneath that heading.
  const headingIdx = markdown.indexOf("## Structured metadata")
  if (headingIdx === -1) return { fence: null, issues: [] }
  const beneath = markdown.slice(headingIdx)
  const fenceMatch = beneath.match(/```json\s*([\s\S]*?)```/)
  if (!fenceMatch) return { fence: null, issues: [] }
  return { fence: fenceMatch[1].trim(), issues: [] }
}

function validateShape(meta, issues) {
  const repos = Array.isArray(meta.repos) ? meta.repos : []
  for (const repo of repos) {
    if (!repo || typeof repo.path !== "string" || !repo.path) issues.push(`repo missing path: ${JSON.stringify(repo)}`)
    if (!repo || typeof repo.role !== "string" || !repo.role) issues.push(`repo missing role: ${JSON.stringify(repo)}`)
  }
  for (const gate of Array.isArray(meta.gates) ? meta.gates : []) {
    for (const field of ["stage", "scope", "baselineRevision", "approval", "date"]) {
      if (!gate || typeof gate[field] !== "string" || !gate[field]) issues.push(`gate ${gate?.id ?? "?"} missing ${field}`)
    }
  }
  for (const ev of Array.isArray(meta.evidence) ? meta.evidence : []) {
    if (!ev || typeof ev.requirement !== "string" || !ev.requirement) issues.push(`evidence missing requirement`)
    if (!ev || typeof ev.command !== "string" || !ev.command) issues.push(`evidence for ${ev?.requirement ?? "?"} missing command`)
    if (!ev || typeof ev.exitCode !== "number" || !Number.isInteger(ev.exitCode)) issues.push(`evidence for ${ev?.requirement ?? "?"} missing integer exitCode`)
    if (!ev || !VALID_RESULTS.includes(ev.result)) issues.push(`evidence for ${ev?.requirement ?? "?"} invalid result`)
    if (!ev || typeof ev.timeApprox !== "string" || !ev.timeApprox) issues.push(`evidence for ${ev?.requirement ?? "?"} missing timeApprox`)
  }
}

export async function loadState(cwd) {
  const file = path.join(cwd, ".teamwork", "state.md")
  let markdown
  try {
    markdown = await readFile(file, "utf8")
  } catch (err) {
    return { found: false, file, reason: err.code === "ENOENT" ? "missing" : "unreadable", narrative: "", metadata: null, legacy: true, corrupt: false, issues: ["state file unreadable"] }
  }

  const { fence } = parseMetadataFence(markdown)
  if (fence === null) {
    return { found: true, file, reason: "missing", narrative: markdown, metadata: null, legacy: true, corrupt: false, issues: ["no structured metadata fence — legacy narrative-only state"] }
  }

  let meta
  try {
    meta = JSON.parse(fence)
  } catch (err) {
    return { found: true, file, reason: "corrupt", narrative: markdown, metadata: null, legacy: false, corrupt: true, issues: [`corrupt metadata JSON: ${err.message}`] }
  }

  const issues = []
  if (meta.version !== 1) {
    return { found: true, file, reason: "unsupported-version", narrative: markdown, metadata: null, legacy: false, corrupt: true, issues: [`unsupported metadata version: ${JSON.stringify(meta.version)} (expected 1)`] }
  }
  validateShape(meta, issues)
  const unknown = Object.keys(meta).filter((k) => !KNOWN_KEYS.has(k))
  if (unknown.length) issues.push(`unknown metadata keys ignored: ${unknown.join(", ")}`)
  return { found: true, file, reason: "ok", narrative: markdown, metadata: meta, legacy: false, corrupt: false, issues }
}
