// Deterministic command-layer evidence validation (REQ-004). Not a runtime gate veto.
import * as git from "./git.mjs"

export const VALID_RESULTS = ["pass", "fail", "skipped"]

export function validateHandoff(evidence, { head = null, actualUncommitted = null, commitCheck = null } = {}) {
  // Pure check against caller-supplied actuals; no I/O.
  const issues_blocked = []
  const issues_flagged = []
  const ev = evidence ?? {}

  if (!ev || typeof ev !== "object") return { status: "blocked", issues: ["handoff missing evidence object"], override: null }
  if (typeof ev.command !== "string" || !ev.command.trim()) issues_blocked.push("missing command")
  if (typeof ev.exitCode !== "number" || !Number.isInteger(ev.exitCode)) issues_blocked.push("missing integer exitCode")
  if (!VALID_RESULTS.includes(ev.result)) issues_blocked.push("invalid result (expected pass|fail|skipped)")
  if (typeof ev.timeApprox !== "string" || !ev.timeApprox.trim()) issues_blocked.push("missing timeApprox")
  if (typeof ev.uncommitted !== "boolean") issues_blocked.push("missing boolean uncommitted")

  if (Array.isArray(ev.commits) && typeof commitCheck === "function") {
    for (const hash of ev.commits) {
      const verdict = commitCheck(hash)
      if (verdict === "not-a-commit") issues_blocked.push(`commit hash is not a commit object: ${hash}`)
      else if (verdict === "unknown") issues_blocked.push(`unknown commit hash: ${hash}`)
      else if (verdict === "unavailable") issues_flagged.push(`commit verification unavailable: ${hash}`)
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
  const unavailable = []
  if (!status.ok) unavailable.push("git status unavailable — actual uncommitted work not verified")
  if (!head) unavailable.push("git HEAD unavailable — not a git repository")
  const existence = new Map()
  for (const hash of commits) {
    const type = await git.gitObjectType(cwd, hash)
    if (type === "commit") existence.set(hash, "ok")
    else if (type !== null) existence.set(hash, "not-a-commit")
    else if (!head) existence.set(hash, "unavailable")
    else existence.set(hash, "unknown")
  }
  const commitCheck = (h) => existence.get(h) ?? "unknown"
  const result = validateHandoff(evidence, { head, actualUncommitted, commitCheck })
  result.head = head
  result.actualUncommitted = actualUncommitted
  result.unavailable = unavailable
  // An override never flips a blocked gate to pass (REQ-004).
  if (unavailable.length && result.status === "pass") result.status = "flagged"
  if (unavailable.length) result.issues = [...result.issues, ...unavailable]
  return result
}

export function formatGate(result) {
  const note = result.override ? ` (override recorded: ${result.override.who} / ${result.override.when} / ${result.override.why})` : ""
  if (result.status === "pass") {
    return `gate: PASS — evidence verified${note}`
  }
  const label = result.status === "blocked" ? "BLOCKED" : "FLAGGED"
  return `gate: ${label} — ${result.issues.join("; ")}${note}`
}
