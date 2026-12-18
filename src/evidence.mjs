// Deterministic command-layer evidence validation (REQ-004). Not a runtime gate veto.
import * as git from "./git.mjs"

export const VALID_RESULTS = ["pass", "fail", "skipped"]

export function validateHandoff(evidence, { head = null, actualUncommitted = null, commitExists = null } = {}) {
  // Pure check against caller-supplied actuals; no I/O.
  const issues_blocked = []
  const issues_flagged = []
  const ev = evidence ?? {}

  if (!ev || typeof ev !== "object") return { status: "blocked", issues: ["handoff missing evidence object"] }
  if (typeof ev.command !== "string" || !ev.command.trim()) issues_blocked.push("missing command")
  if (typeof ev.exitCode !== "number" || !Number.isInteger(ev.exitCode)) issues_blocked.push("missing integer exitCode")
  if (!VALID_RESULTS.includes(ev.result)) issues_blocked.push("invalid result (expected pass|fail|skipped)")
  if (typeof ev.timeApprox !== "string" || !ev.timeApprox.trim()) issues_blocked.push("missing timeApprox")
  if (typeof ev.uncommitted !== "boolean") issues_blocked.push("missing boolean uncommitted")

  if (Array.isArray(ev.commits) && commitExists) {
    for (const hash of ev.commits) {
      if (commitExists(hash) === false) issues_blocked.push(`unknown commit hash: ${hash}`)
    }
  }

  if (ev.exitCode !== undefined && ev.result && ev.exitCode !== 0 && ev.result === "pass") {
    issues_flagged.push(`exit code ${ev.exitCode} with result pass`)
  }
  if (ev.exitCode === 0 && ev.result === "fail") {
    issues_flagged.push("exit code 0 with result fail")
  }

  if (actualUncommitted !== null && typeof ev.uncommitted === "boolean" && ev.uncommitted !== actualUncommitted) {
    issues_flagged.push(`uncommitted work mismatch: evidence says ${ev.uncommitted}, actual is ${actualUncommitted}`)
  }

  const override = ev.validation?.override
  if (override !== undefined && (override === null || typeof override !== "object")) {
    issues_blocked.push("override record must be an object with who/when/why")
  } else if (override) {
    const missing = ["who", "when", "why"].filter((k) => !override[k] || typeof override[k] !== "string" || !override[k].trim())
    if (missing.length) issues_blocked.push(`override missing required fields: ${missing.join(", ")}`)
  }

  const issues = [...issues_blocked, ...issues_flagged]
  if (issues_blocked.length) return { status: "blocked", issues: issues_blocked, override: override ?? null }
  if (issues_flagged.length) return { status: "flagged", issues: issues_flagged, override: override ?? null }
  return { status: "pass", issues: [], override: override ?? null }
}

export async function verifyEvidence(cwd, evidence) {
  // Resolves actuals against live git; injects result into validateHandoff.
  const head = await git.gitHead(cwd)
  const status = await git.gitStatus(cwd)
  const actualUncommitted = status.ok ? status.files.length > 0 : null
  const commits = Array.isArray(evidence?.commits) ? evidence.commits : []
  const existence = new Map(await Promise.all(commits.map(async (h) => [h, await git.gitCommitExists(cwd, h)])))
  const commitExists = (h) => existence.get(h)
  const result = validateHandoff(evidence, { head, actualUncommitted, commitExists })
  result.head = head
  result.actualUncommitted = actualUncommitted
  return result
}

export function formatGate(result) {
  if (result.status === "pass") {
    const note = result.override ? ` (override recorded: ${result.override.who} / ${result.override.when} / ${result.override.why})` : ""
    return `gate: PASS — evidence verified${note}`
  }
  const label = result.status === "blocked" ? "BLOCKED" : "FLAGGED"
  const note = result.override ? ` (override recorded: ${result.override.who} / ${result.override.when} / ${result.override.why})` : ""
  return `gate: ${label} — ${result.issues.join("; ")}${note}`
}
