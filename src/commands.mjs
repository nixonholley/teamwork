// Shared /tw report dispatcher. No writes to state; read-only over state and Git.
import { readFile, readdir } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import * as state from "./state.mjs"
import * as git from "./git.mjs"
import { validateHandoff, verifyEvidence, formatGate } from "./evidence.mjs"
import { plan as planDeps, formatPlan } from "./planner.mjs"

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..")

const SUBCOMMANDS = ["status", "resume", "trace", "history"]
const HAND_OFF_REQUIRED = ["command", "exit code", "result", "timeApprox", "commits (verified)", "uncommitted work (claim + actual)"]

export function usage() {
  return `Usage: /tw status | /tw resume | /tw trace <REQ-ID> | /tw history\nDefaults to status. Reports are read-only; OpenCode runtime gate-veto is not claimed.`
}

function narrativeSection(narrative, heading) {
  // Extract a "## <heading>" section (until the next "## " heading or EOF).
  const lines = String(narrative ?? "").split(/\r?\n/)
  const headingRe = new RegExp(`^## ${heading}(?:\\s|$)`)
  const start = lines.findIndex((l) => headingRe.test(l))
  if (start === -1) return null
  let end = lines.length
  for (let i = start + 1; i < lines.length; i++) {
    if (/^## /.test(lines[i])) { end = i; break }
  }
  return lines.slice(start + 1, end).join("\n").trim() || null
}

// Current stage / next handoff: "## <heading>" section first, then "- <Label>: value" bullet.
function narrativeStage(narrative) {
  return narrativeField(narrative, "Current stage", /^-\s*Stage:\s*(.+)$/m)
}
function narrativeNextHandoff(narrative) {
  return narrativeField(narrative, "Next handoff", /^-\s*Next handoff:\s*(.+)$/m)
}
function narrativeField(narrative, heading, bulletPattern) {
  const section = narrativeSection(narrative, heading)
  if (section) return section.split("\n")[0].trim()
  const m = String(narrative ?? "").match(bulletPattern)
  return m ? m[1].trim() : null
}

export async function parseRequirementsDoc(cwd) {
  // Project doc first; otherwise fall back to the requirements doc shipped in the package.
  const candidates = [
    { path: path.join(cwd, "docs", "feature-suite-requirements.md"), source: "project" },
    { path: path.join(repoRoot, "docs", "feature-suite-requirements.md"), source: "packaged" },
  ]
  for (const candidate of candidates) {
    let markdown
    try {
      markdown = await readFile(candidate.path, "utf8")
    } catch { continue }
    const sections = markdown.split(/^## /m)
    const requirements = {}
    for (const section of sections) {
      const m = section.match(/^(REQ-\d+)/)
      if (!m) continue
      const id = m[1]
      const acs = [...section.matchAll(/AC-\d+-\d+/g)].map((x) => x[0])
      requirements[id] = [...new Set(acs)]
    }
    return { found: true, source: candidate.source, path: candidate.path, requirements, issues: [] }
  }
  return { found: false, source: "missing", path: null, requirements: {}, issues: ["requirements document missing (project and packaged fallback)"] }
}

export async function findTests(cwd, reqId) {
  const dir = path.join(cwd, "tests")
  try {
    const entries = await readdir(dir)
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

function parseMeta(meta) {
  return meta ?? {}
}

async function evidenceBlockers(cwd, meta) {
  // Returns { evidenceResults: [{ requirement, verdict }], gaps: [strings], blockers: [strings] }
  const evidenceResults = []
  const gaps = []
  const blockers = []
  for (const ev of meta.evidence ?? []) {
    const v = await verifyEvidence(cwd, ev)
    evidenceResults.push({ requirement: ev.requirement, verdict: v })
    if (v.status === "blocked") blockers.push(`${ev.requirement}: evidence blocked — ${v.issues.join("; ")}`)
    else if (v.status === "flagged") gaps.push(`${ev.requirement}: evidence flagged — ${v.issues.join("; ")}`)
  }
  return { evidenceResults, gaps, blockers }
}

export async function cmdStatus(cwd) {
  const s = await state.loadState(cwd)
  if (!s.found) {
    return `No .teamwork/state.md found in the current project.\nNext step: run /tw resume after an initial coordinator state file is created, or create .teamwork/state.md with a structured metadata fence (see docs/feature-suite-design.md).`
  }
  const lines = [`## /tw status — ${s.file}`, ""]
  if (s.corrupt) lines.push(`BLOCKED: ${s.issues.join("; ")}`, "", "Narrative fallback (not a passing gate):", s.narrative, "")
  if (s.legacy) {
    lines.push(`LEGACY: no structured metadata fence — narrative reading only`, "")
    const stage = narrativeStage(s.narrative)
    const nextHandoff = narrativeNextHandoff(s.narrative)
    if (stage) lines.push(`Stage: ${stage}`)
    if (nextHandoff) lines.push(`Next handoff: ${nextHandoff}`)
    lines.push("", "Narrative:", s.narrative, "")
  }
  if (s.metadata) {
    const meta = s.metadata
    const stage = narrativeStage(s.narrative)
    const nextHandoff = narrativeNextHandoff(s.narrative)
    lines.push(`Current stage: ${stage ?? "(not recorded in narrative or metadata)"}`)
    lines.push(`Objective: ${meta.objective ?? "(not recorded)"}`)
    lines.push(`Baseline: ${meta.baseline?.revision ?? "(not recorded)"}${meta.baseline?.date ? ` (${meta.baseline.date})` : ""}`)

    // Requirements + status.
    const reqs = meta.requirements ?? []
    const counts = { done: 0, "in-progress": 0, planned: 0 }
    for (const r of reqs) counts[r.status === "done" ? "done" : r.status === "in-progress" ? "in-progress" : "planned"]++
    lines.push("", `Requirements: ${reqs.length} declared (${counts.done} done, ${counts["in-progress"]} in progress, ${counts.planned} planned)`)
    for (const r of reqs) lines.push(`  - ${r.id} — ${r.status ?? "unknown"}`)

    // Repositories + ownership.
    lines.push("", "Repositories and ownership:")
    if (!(meta.repos ?? []).length) lines.push("  none recorded")
    for (const repo of meta.repos ?? []) {
      lines.push(`  - ${repo.path} — role: ${repo.role}${repo.purpose ? ` — ${repo.purpose}` : ""}`)
      lines.push(`    owns: ${(repo.owns ?? []).join(", ") || "(none declared)"}`)
    }

    // Evidence: aggregate gaps and blockers. Overrides never flip a blocked gate to pass.
    const { evidenceResults, gaps, blockers } = await evidenceBlockers(cwd, meta)
    const eviReqs = new Set(evidenceResults.map((r) => r.requirement))
    const noEvidence = reqs.filter((r) => !eviReqs.has(r.id))
    lines.push("", "Evidence:")
    if (!evidenceResults.length) lines.push("  none recorded")
    for (const er of evidenceResults) {
      // Reported validation status/issues are recomputed at report time — recorded values are not trusted.
      lines.push(`  - ${er.requirement}: ${formatGate(er.verdict)}`)
    }
    for (const r of noEvidence) lines.push(`  - ${r.id}: no evidence record — gap`)
    const gatesInv = (meta.gates ?? []).filter((g) => g.invalidated)
    const indexedBlockers = blockers.map((b) => `blocked — ${b}`)
    const indexedGaps = gaps.map((g) => `flagged — ${g}`)
    for (const r of noEvidence) indexedGaps.push(`no evidence record — ${r.id}`)
    if (gatesInv.length) for (const g of gatesInv) indexedGaps.push(`invalidated gate — ${g.id ?? "?"}: ${g.invalidated?.reason ?? "?"}`)
    if (s.issues.length) for (const i of s.issues) indexedGaps.push(`metadata issue — ${i}`)
    const allGaps = [...indexedBlockers, ...indexedGaps]
    if (allGaps.length) {
      lines.push("", `Gaps and blockers (${allGaps.length}):`)
      for (const g of allGaps) lines.push(`  - ${g}`)
    } else {
      lines.push("No evidence gaps or blockers.")
    }

    lines.push("", "Gates:")
    for (const g of meta.gates ?? []) {
      const inv = g.invalidated ? ` — INVALIDATED (${g.invalidated.reason ?? "?"})` : ""
      lines.push(`  - ${g.id ?? "?"} (${g.stage} / ${g.scope}) — approved by ${g.approval}, ${g.date}${inv}`)
    }
    if (!(meta.gates ?? []).length) lines.push("  none recorded")

    // Multi-repo schedule when declared.
    if ((meta.repos ?? []).length) {
      const result = planDeps(meta.repos)
      lines.push("", "Multi-repo schedule (shared planner, coordinator retains assignment):", formatPlan(result))
    }

    // Next approval: derive from the first pending requirement or gate, not the last approved gate.
    const pending = reqs.filter((r) => r.status !== "done")
    lines.push("", "Next approval required:")
    if (pending.length) {
      const first = pending[0]
      lines.push(`  ${first.id} (${first.status ?? "unknown"}) — first pending requirement`)
      const gate = (meta.gates ?? []).filter((g) => !g.invalidated).sort((a, b) => String(a.date).localeCompare(String(b.date)))[0]
      if (gate) lines.push(`  Related gate: ${gate.id ?? "?"} (${gate.stage} / ${gate.scope}) — not presented as approved by this report`)
    } else {
      // All requirements marked done: no old approved gate is presented as the next approval.
      lines.push("  All requirements marked done — completion recorded; no next approval required.")
      lines.push("  (no pending next gate exists in recorded metadata; history above shows prior approvals)")
    }
    if (nextHandoff) lines.push(`Next handoff (narrative): ${nextHandoff.split("\n")[0]}`)
  }
  if (s.corrupt) lines.push("", "BLOCKED: metadata is corrupt — refusing to present a passing gate. See narrative above.")
  return lines.join("\n")
}

export async function cmdResume(cwd) {
  const s = await state.loadState(cwd)
  if (!s.found) {
    return `No .teamwork/state.md found in the current project — reconciliation stops. Git alone will not reconstruct state.\nNext step: create .teamwork/state.md with a structured metadata fence (see docs/feature-suite-design.md), then run /tw resume.`
  }
  if (s.corrupt) {
    return `BLOCKED: metadata corrupt — ${s.issues.join("; ")}\nCannot reconcile against corrupt metadata. Narrative preserved above.\n\n${s.narrative}`
  }

  const head = await git.gitHead(cwd)
  const status = await git.gitStatus(cwd)
  const diffStat = await git.gitDiff(cwd)
  const log = await git.gitLog(cwd, 10)
  const actualUncommitted = status.ok ? status.files.length > 0 : null
  const lines = [`## /tw resume — ${s.file}`, ""]
  lines.push(`HEAD: ${head ?? "(git unavailable — not a git repository)"}`)
  lines.push(`Working tree (excluding .teamwork/): ${status.ok ? (status.files.length ? status.files.join(", ") : "clean") : "(git unavailable — actual tree NOT verified)"}`)
  if (diffStat) lines.push(`Diff stat:\n${diffStat}`)

  const meta = s.metadata
  if (!meta) {
    lines.push("", `LEGACY: no structured metadata — reconciliation is narrative-only.`, "", s.narrative)
    return lines.join("\n")
  }

  const drift = []
  // Reported completion claims vs actual Git state. Drops the dead uncommittedExpectation path.
  const evidenceByReq = new Map((meta.evidence ?? []).map((e) => [e.requirement, e]))
  for (const req of meta.requirements ?? []) {
    if (req.status === "done") {
      if (actualUncommitted === true) {
        drift.push(`requirement ${req.id} reported done but working tree has uncommitted work: ${status.files.join(", ")}`)
        const affected = (meta.gates ?? []).filter((g) => !g.invalidated)
        lines.push(`affected approvals: ${affected.length ? affected.map((g) => `${g.id ?? "?"} (${g.stage} / ${g.scope})`).join(", ") : "(none non-invalidated)"}`)
      }
      const ev = evidenceByReq.get(req.id)
      if (ev) {
        const v = await verifyEvidence(cwd, ev)
        if (v.status !== "pass") drift.push(`${req.id} evidence unverified: ${v.issues.join("; ")}`)
        else if (ev.uncommitted !== actualUncommitted && actualUncommitted !== null) drift.push(`${req.id} evidence claims uncommitted=${ev.uncommitted} but tree is ${actualUncommitted ? "dirty" : "clean"}`)
      }
    }
  }
  // Evidence claims regardless of requirement status.
  for (const ev of meta.evidence ?? []) {
    const v = await verifyEvidence(cwd, ev)
    if (v.status !== "pass") drift.push(`evidence for ${ev.requirement} not verified: ${v.issues.join("; ")}`)
    if (actualUncommitted !== null && ev.uncommitted !== actualUncommitted) drift.push(`evidence for ${ev.requirement} claims uncommitted=${ev.uncommitted} but tree is ${actualUncommitted ? "dirty" : "clean"}`)
  }
  // Stale approvals: any non-invalidated gate approved against a baseline that is not HEAD.
  const stale = (meta.gates ?? []).filter((g) => !g.invalidated && g.baselineRevision && head && g.baselineRevision !== head)
  if (stale.length) drift.push(`stale approvals (baseline != HEAD): ${stale.map((g) => `${g.id ?? "?"} (approved ${g.baselineRevision.slice(0, 8)})`).join(", ")}`)
  const invalidated = (meta.gates ?? []).filter((g) => g.invalidated)
  if (invalidated.length) drift.push(`invalidated approvals: ${invalidated.map((g) => `${g.id ?? "?"} (${g.invalidated?.reason ?? "?"})`).join(", ")}`)

  lines.push("", drift.length ? `FLAGGED: ${drift.length} drift item(s) — do not present stale approvals as valid:` : "No drift detected.")
  for (const d of drift) lines.push(`  - ${d}`)

  // Next worker brief: recorded evidence vs what the next worker must produce; no duplication.
  const nextHandoff = narrativeNextHandoff(s.narrative)
  const pending = (meta.requirements ?? []).filter((r) => r.status !== "done")
  const firstPending = pending[0]
  const nextGate = (meta.gates ?? []).filter((g) => !g.invalidated).sort((a, b) => String(a.date).localeCompare(String(b.date)))[0]
  const recordedEv = meta.evidence ?? []
  lines.push("", "Next worker brief (from metadata/narrative — no invented approvals):")
  if (nextHandoff) lines.push(`  Next handoff (narrative): ${nextHandoff.split("\n")[0]}`)
  else lines.push("  Next stage/scope: (not recorded in narrative or metadata)")
  if (firstPending) {
    lines.push(`  Pending requirement: ${firstPending.id} (${firstPending.status ?? "unknown"}) — scope: ${firstPending.acceptance?.join(", ") ?? "(not recorded)"}`)
  } else {
    lines.push("  Next stage/scope: all requirements marked done — no explicit pending next gate recorded")
    if (nextGate) lines.push(`  (most recent recorded gate is historical, not next: ${nextGate.id ?? "?"} (${nextGate.stage} / ${nextGate.scope}))`)
  }
  const owned = (meta.repos ?? []).flatMap((r) => (r.owns ?? []).map((f) => `${r.path}: ${f}`))
  lines.push(`  Candidate owned files: ${owned.length ? owned.join("; ") : "(none declared in metadata)"}`)
  if (recordedEv.length) {
    lines.push("  Recorded evidence (must not be presented as verified without re-check):")
    for (const e of recordedEv) lines.push(`    - ${e.requirement}: ${e.command} (exit ${e.exitCode}, ${e.result}, ${e.timeApprox}) — ${Array.isArray(e.commits) && e.commits.length ? "commits: " + e.commits.join(", ") : "no commits recorded"}`)
    lines.push(`  Next worker must produce new evidence: ${HAND_OFF_REQUIRED.join(", ")}`)
  } else {
    lines.push(`  Required evidence: ${HAND_OFF_REQUIRED.join(", ")} — NONE recorded; must be produced by the next worker, not inferred here`)
  }

  lines.push("", "Most recent commits:")
  if (!log.length) lines.push("  (git unavailable or no commits)")
  for (const c of log) lines.push(`  ${c.hash.slice(0, 12)} ${c.subject}`)
  return lines.join("\n")
}

export async function cmdTrace(cwd, reqId) {
  if (!reqId) return `Error: missing REQ-ID argument. Usage: /tw trace <REQ-ID>`
  if (!/^REQ-\d{3}$/.test(reqId)) return `Error: unknown REQ-ID format: ${reqId}. Usage: /tw trace <REQ-ID>`
  const s = await state.loadState(cwd)
  if (!s.found) return `Error: no .teamwork/state.md found — trace cannot run.`

  const reqDoc = await parseRequirementsDoc(cwd)
  const docAcs = reqDoc.requirements[reqId] ?? []
  const declared = (s.metadata?.requirements ?? []).find((r) => r.id === reqId)

  // Well-formed but unknown ID: not in the requirements doc and not in metadata.
  if (!declared && docAcs.length === 0 && Object.keys(reqDoc.requirements).length > 0 && !reqDoc.requirements[reqId]) {
    return `Error: unknown REQ-ID: ${reqId} — not declared in structured metadata and not present in the requirements document (${reqDoc.source}). Usage: /tw trace <REQ-ID>`
  }

  const gaps = []
  const lines = [`## /tw trace — ${reqId}`, ""]
  if (s.corrupt) {
    gaps.push("metadata corrupt")
    lines.push(`BLOCKED: metadata corrupt — ${s.issues.join("; ")}`, "")
  }

  // Requirement + acceptance coverage.
  if (!declared) {
    gaps.push("requirement not declared in structured metadata")
    lines.push(`requirement not declared: ${reqId} is not in structured metadata`)
  } else {
    lines.push(`Requirement declared: ${reqId} (status: ${declared.status ?? "unknown"}), acceptance: ${declared.acceptance?.join(", ") ?? "(none)"}`)
    const missingAc = docAcs.filter((ac) => !(declared.acceptance ?? []).includes(ac))
    if (missingAc.length) {
      gaps.push(`acceptance coverage gap: ${missingAc.join(", ")} (in requirements document, not recorded in metadata)`)
      lines.push(`acceptance coverage gap: ${missingAc.join(", ")} (in requirements document, not recorded in metadata)`)
    }
  }
  lines.push(`Requirements document: ${reqDoc.found ? `found (${docAcs.length ? docAcs.join(", ") : "no acceptance criteria parsed"}) — source: ${reqDoc.source} (${reqDoc.path})` : "missing (project and packaged fallback)"}`)
  if (!reqDoc.found) gaps.push("requirements document missing")

  // Tests.
  const testResult = await findTests(cwd, reqId)
  if (!testResult.files.length) {
    gaps.push(`test missing: no tests cite ${reqId}`)
    lines.push(`test missing: no tests cite ${reqId}`)
  } else lines.push(`Tests: ${testResult.files.join(", ")}`)

  // Evidence — live verification; verdict derives from these same live results.
  const ev = (s.metadata?.evidence ?? []).filter((e) => e.requirement === reqId)
  const evidenceVerdicts = []
  if (!ev.length) {
    gaps.push(`evidence missing: no evidence record for ${reqId}`)
    lines.push(`evidence missing: no evidence record for ${reqId}`)
  } else {
    for (const e of ev) {
      const v = await verifyEvidence(cwd, e)
      evidenceVerdicts.push(v)
      lines.push(`Evidence: ${formatGate(v)} (${e.command}, exit ${e.exitCode}, ${e.timeApprox})`)
      if (v.status !== "pass") {
        gaps.push(`evidence ${e.command} not verified: ${v.issues.join("; ")}`)
        lines.push(`unverified evidence: ${v.issues.join("; ")}`)
      }
    }
  }

  // Gate attribution: explicit REQ-ID reference in gate scope only.
  const gates = (s.metadata?.gates ?? []).filter((g) => String(g.scope ?? "").includes(reqId))
  if (!gates.length) {
    gaps.push(`gate not recorded: no gate record references ${reqId}`)
    lines.push(`gate not recorded: no gate record references ${reqId}`)
  }
  const invalidGates = gates.filter((g) => g.invalidated || ["blocked", "flagged"].includes(g.validationResult))
  for (const g of invalidGates) {
    const reason = g.invalidated ? `invalidated (${g.invalidated.reason ?? "?"})` : `validation ${g.validationResult}`
    gaps.push(`gate not valid: ${g.id ?? "?"} (${reason})`)
    lines.push(`Gate: ${g.id ?? "?"} (${g.stage} / ${g.scope}) — INVALID COVERAGE — not counted as an approved gate (${reason})`)
  }
  for (const g of gates.filter((g) => !invalidGates.includes(g))) {
    lines.push(`Gate: ${g.id ?? "?"} (${g.stage} / ${g.scope}) — approved ${g.approval} ${g.date}`)
  }

  if (gaps.length) lines.push("", "Gaps:")
  for (const g of gaps) lines.push(`  - ${g}`)
  lines.push("", gaps.length ? `Trace: INCOMPLETE — ${gaps.length} gap(s); not a pass` : `Trace: coverage complete (command-layer)`)
  return lines.join("\n")
}

export async function cmdHistory(cwd) {
  const s = await state.loadState(cwd)
  if (!s.found) return `No .teamwork/state.md found in the current project.\nNext step: run /tw history after the coordinator creates state.`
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
