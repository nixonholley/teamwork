// Shared /tw report dispatcher. No writes to state; read-only over state and Git.
import { readFile } from "node:fs/promises"
import path from "node:path"
import * as state from "./state.mjs"
import * as git from "./git.mjs"
import { validateHandoff, verifyEvidence, formatGate } from "./evidence.mjs"
import { plan as planDeps, formatPlan } from "./planner.mjs"

const SUBCOMMANDS = ["status", "resume", "trace", "history"]

export function usage() {
  return `Usage: /tw status | /tw resume | /tw trace <REQ-ID> | /tw history\nDefaults to status. Reports are read-only; OpenCode runtime gate-veto is not claimed.`
}

export async function parseRequirementsDoc(cwd) {
  const file = path.join(cwd, "docs", "feature-suite-requirements.md")
  let markdown
  try {
    markdown = await readFile(file, "utf8")
  } catch {
    return { found: false, requirements: {}, issues: ["requirements document missing"] }
  }
  const sections = markdown.split(/^## /m)
  const requirements = {}
  for (const section of sections) {
    const m = section.match(/^(REQ-\d+)/)
    if (!m) continue
    const id = m[1]
    const acs = [...section.matchAll(/AC-\d+-\d+/g)].map((x) => x[0])
    requirements[id] = [...new Set(acs)]
  }
  return { found: true, requirements, issues: [] }
}

export async function findTests(cwd, reqId) {
  const dir = path.join(cwd, "tests")
  try {
    const entries = await import("node:fs/promises").then((m) => m.readdir(dir))
    const hits = []
    for (const f of entries) {
      if (!f.endsWith(".test.mjs") && !f.endsWith(".test.js")) continue
      const content = await readFile(path.join(dir, f), "utf8")
      if (content.includes(reqId)) hits.push(f)
    }
    return { found: entries.length > 0 || hits.length > 0, files: hits }
  } catch {
    return { found: false, files: [] }
  }
}

async function loadStateSafe(cwd) {
  return await state.loadState(cwd)
}

export async function cmdStatus(cwd) {
  const s = await loadStateSafe(cwd)
  if (!s.found) {
    return `No .teamwork/state.md found in the current project.\nNext step: run /tw resume after an initial coordinator state file is created, or create .teamwork/state.md with a structured metadata fence (see docs/feature-suite-design.md).`
  }
  const lines = [`## /tw status — ${s.file}`, ""]
  if (s.corrupt) lines.push(`BLOCKED: ${s.issues.join("; ")}`, "", "Narrative fallback (not a passing gate):", s.narrative, "")
  if (s.legacy) lines.push(`LEGACY: no structured metadata fence — narrative reading only`, "")
  if (s.metadata) {
    const meta = s.metadata
    lines.push(`Objective: ${meta.objective ?? "(not recorded)"}`)
    lines.push(`Baseline: ${meta.baseline?.revision ?? "(not recorded)"}${meta.baseline?.date ? ` (${meta.baseline.date})` : ""}`)
    lines.push("", "Repositories:")
    for (const repo of meta.repos ?? []) lines.push(`  - ${repo.path} — role: ${repo.role}${repo.purpose ? ` — ${repo.purpose}` : ""}`)
    lines.push("", "Requirements:")
    for (const r of meta.requirements ?? []) lines.push(`  - ${r.id} — ${r.status ?? "unknown"}`)
    lines.push("", "Blockers / issues:")
    if (s.issues.length === 0) lines.push("  none")
    else for (const i of s.issues) lines.push(`  - ${i}`)

    // Evidence verification per requirement.
    const reqIds = new Set((meta.evidence ?? []).map((e) => e.requirement))
    lines.push("", "Evidence:")
    let gateIssues = 0
    for (const ev of meta.evidence ?? []) {
      const v = await verifyEvidence(cwd, ev)
      gateIssues += v.issues.length ? 1 : 0
      lines.push(`  - ${ev.requirement}: ${formatGate(v)}`)
    }
    if (!(meta.evidence ?? []).length) lines.push("  none recorded")

    lines.push("", "Gates:")
    for (const g of meta.gates ?? []) {
      const inv = g.invalidated ? ` — INVALIDATED (${g.invalidated.reason ?? "?"})` : ""
      lines.push(`  - ${g.id ?? "?"} (${g.stage} / ${g.scope}) — approved by ${g.approval}, ${g.date}${inv}`)
    }
    if (!(meta.gates ?? []).length) lines.push("  none recorded")

    // Multi-repo schedule when declared.
    if (meta.repos?.length) {
      const result = planDeps(meta.repos)
      lines.push("", "Multi-repo schedule (shared planner, coordinator retains assignment):", formatPlan(result))
    }

    if (!s.corrupt && !s.legacy) {
      const pending = (meta.requirements ?? []).filter((r) => r.status !== "done").map((r) => r.id)
      lines.push("", "Next approval required:")
      const gate = (meta.gates ?? []).filter((g) => !g.invalidated).pop()
      if (gate) lines.push(`  ${gate.stage} gate — scope: ${gate.scope} (baseline ${gate.baselineRevision})`)
      lines.push(pending.length ? `  Pending requirements: ${pending.join(", ")}` : "  All requirements marked done.")
    }
  }
  if (s.corrupt) lines.push("", "BLOCKED: metadata is corrupt — refusing to present a passing gate. See narrative above.")
  return lines.join("\n")
}

export async function cmdResume(cwd) {
  const s = await loadStateSafe(cwd)
  if (!s.found) {
    return `No .teamwork/state.md found in the current project — reconciliation stops. Git alone will not reconstruct state.\nNext step: create .teamwork/state.md with structured metadata, then run /tw resume.`
  }
  if (s.corrupt) {
    return `BLOCKED: metadata corrupt — ${s.issues.join("; ")}\nCannot reconcile against corrupt metadata. Narrative preserved above.\n\n${s.narrative}`
  }

  const head = await git.gitHead(cwd)
  const status = await git.gitStatus(cwd)
  const diffStat = await git.gitDiff(cwd)
  const log = await git.gitLog(cwd, 10)
  const lines = [`## /tw resume — ${s.file}`, ""]
  lines.push(`HEAD: ${head ?? "(unavailable)"}`)
  lines.push(`Working tree (excluding .teamwork/): ${status.ok ? (status.files.length ? status.files.join(", ") : "clean") : "(git unavailable)"}`)
  if (diffStat) lines.push(`Diff stat:\n${diffStat}`)

  const meta = s.metadata
  if (meta) {
    const drift = []
    const expectedUncommitted = meta.uncommittedExpectation ?? null
    // Any stale/invalidated gate flagged.
    const staleGates = (meta.gates ?? []).filter((g) => g.invalidated)
    const headMismatch = (meta.gates ?? []).filter((g) => g.baselineRevision && head && g.baselineRevision !== head && g.baselineRevision !== meta.baseline?.revision)
    if (staleGates.length) drift.push(`stale/invalidated approvals: ${staleGates.map((g) => `${g.id ?? "?"} (${g.invalidated?.reason ?? "?"})`).join(", ")}`)
    if (headMismatch.length) drift.push(`baseline revision drift: ${headMismatch.map((g) => g.id ?? "?").join(", ")} (gate baseline != HEAD)`)
    const flagged = drift.length
    lines.push("", flagged ? `FLAGGED: ${drift.length} drift item(s) — do not present stale approvals as valid:` : "No drift detected.")
    if (flagged) for (const d of drift) lines.push(`  - ${d}`)
    lines.push(`Reported-vs-actual: ${status.files.length ? `uncommitted files present: ${status.files.join(", ")}` : "tree clean (matches reported state)"}`)

    lines.push("", "Next worker brief (from metadata — no invented approvals):")
    const pending = (meta.requirements ?? []).filter((r) => r.status !== "done").map((r) => r.id)
    if (pending.length) lines.push(`  Pending: ${pending.join(", ")}`)
    else lines.push("  All requirements marked done.")
    lines.push(`  Assignments: none recorded in structured metadata — narrative preserved. No assignment invented.`)
    lines.push("", "Most recent commits:")
    for (const c of log) lines.push(`  ${c.hash.slice(0, 12)} ${c.subject}`)
  } else {
    lines.push("", `LEGACY: no structured metadata — reconciliation is narrative-only.`, "", s.narrative)
  }
  return lines.join("\n")
}

export async function cmdTrace(cwd, reqId) {
  if (!reqId) return `Error: missing REQ-ID argument. Usage: /tw trace <REQ-ID>`
  if (!/^REQ-\d{3}$/.test(reqId)) return `Error: unknown REQ-ID format: ${reqId}. Usage: /tw trace <REQ-ID>`
  const s = await loadStateSafe(cwd)
  if (!s.found) return `Error: no .teamwork/state.md found — trace cannot run.`

  const reqDoc = await parseRequirementsDoc(cwd)
  const lines = [`## /tw trace — ${reqId}`, ""]
  if (s.corrupt) lines.push(`BLOCKED: metadata corrupt — ${s.issues.join("; ")}`, "")

  const declared = (s.metadata?.requirements ?? []).find((r) => r.id === reqId)
  const docAcs = reqDoc.requirements[reqId] ?? []
  const testResult = await findTests(cwd, reqId)
  const ev = (s.metadata?.evidence ?? []).filter((e) => e.requirement === reqId)
  const gates = (s.metadata?.gates ?? []).filter((g) => (g.scope ?? "").includes(reqId) || (g.stage ?? "").toLowerCase().includes("development"))

  if (!declared) lines.push(`requirement not declared: ${reqId} is not in structured metadata`)
  else lines.push(`Requirement declared: ${reqId} (status: ${declared.status ?? "unknown"}), acceptance: ${declared.acceptance?.join(", ") ?? "(none)"}`)
  lines.push(`Requirements document: ${reqDoc.found ? (docAcs.length ? `found (${docAcs.join(", ")})` : "found (no acceptance criteria parsed)") : "missing"}`)

  if (!testResult.files.length) lines.push(`test missing: no tests cite ${reqId}`)
  else lines.push(`Tests: ${testResult.files.join(", ")}`)

  if (!ev.length) lines.push(`evidence missing: no evidence record for ${reqId}`)
  else {
    for (const e of ev) {
      const v = await verifyEvidence(cwd, e)
      lines.push(`Evidence: ${formatGate(v)} (${e.command}, exit ${e.exitCode}, ${e.timeApprox})`)
      if (v.status !== "pass") lines.push(`unverified evidence: ${v.issues.join("; ")}`)
    }
  }

  if (gates.length === 0 && !(s.metadata?.gates ?? []).length) lines.push(`gate not recorded: no gate record for ${reqId}`)
  else if (!gates.length) lines.push(`gate not recorded: no gate record references ${reqId}`)
  else for (const g of gates) lines.push(`Gate: ${g.id ?? "?"} (${g.stage} / ${g.scope}) — ${g.invalidated ? `INVALIDATED (${g.invalidated.reason ?? "?"})` : "approved " + g.approval + " " + g.date}`)

  const anyGap = !declared || !testResult.files.length || !ev.length || ev.some((e) => true) && !ev.every((e) => validateHandoff(e).status === "pass")
  lines.push("", anyGap ? `Trace: INCOMPLETE — gaps above; not a pass` : `Trace: coverage complete (command-layer)`)
  return lines.join("\n")
}

export async function cmdHistory(cwd) {
  const s = await loadStateSafe(cwd)
  if (!s.found) return `No .teamwork/state.md found in the current project.\nNext step: run /tw status after the coordinator creates state.`
  if (s.corrupt) return `BLOCKED: metadata corrupt — ${s.issues.join("; ")}\n\n${s.narrative}`
  if (s.legacy || !s.metadata) {
    return `LEGACY: no structured metadata — history unavailable from machine-readable records.\n\n${s.narrative}`
  }
  const gates = [...(s.metadata.gates ?? [])].sort((a, b) => String(a.date).localeCompare(String(b.date)))
  const lines = [`## /tw history — ${gates.length} gate record(s) (chronological)`, ""]
  for (const g of gates) {
    const inv = g.invalidated ? ` — INVALIDATED (reason: ${g.invalidated.reason ?? "?"}, date: ${g.invalidated.date ?? "?"})` : ""
    lines.push(`${g.date} — ${g.id ?? "?"} | ${g.stage} / ${g.scope} | approved by ${g.approval} | baseline ${g.baselineRevision}${inv}`)
  }
  if (s.metadata.baseline) lines.push("", `Baseline: ${s.metadata.baseline.revision} (${s.metadata.baseline.date ?? "?"})`)
  if (!gates.length) lines.push("No gate records found — nothing invented.")
  return lines.join("\n")
}

export async function runTw(cwd, argv) {
  const args = [...argv]
  const sub = args.shift() ?? "status"
  if (sub === "status") return await cmdStatus(cwd)
  if (sub === "resume") return await cmdResume(cwd)
  if (sub === "history") return await cmdHistory(cwd)
  if (sub === "trace") return await cmdTrace(cwd, args[0])
  return `${usage()}\nError: unknown subcommand: ${sub}`
}
