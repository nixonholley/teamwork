// Pure dependency graph planner for multi-repo projects (REQ-005). No /tw plan subcommand.
// plan(repos) -> { waves, cycles, sharedFiles, rows, duplicatePaths, warnings }
// Each repo: { path, role, purpose, dependsOn: [paths], owns: [files] }
// Invalid entries are skipped with warnings; unknown dependencies are reported.

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0
}

function cleanList(value, label, warnings) {
  // Each entry must be a non-empty string; malformed values are dropped with a warning.
  if (!Array.isArray(value)) {
    if (value !== undefined && value !== null) warnings.push(`${label} must be an array; ignoring`)
    return []
  }
  const out = []
  for (const item of value) {
    if (isNonEmptyString(item)) out.push(item.trim())
    else warnings.push(`invalid ${label} entry dropped: ${JSON.stringify(item)}`)
  }
  return out
}

// Normalize a pattern to its directory prefix (everything before the first glob segment).
function prefixOf(pattern) {
  const segs = String(pattern).replace(/\/+$/, "").split("/")
  const out = []
  for (const seg of segs) {
    if (seg.includes("*")) break
    out.push(seg)
  }
  return out.join("/")
}

// True when two owner patterns can match the same file (exact match, or exact path
// under a globbed prefix, or glob prefixes nesting across each other).
export function patternsOverlap(a, b) {
  const na = String(a).replace(/\/+$/, "")
  const nb = String(b).replace(/\/+$/, "")
  if (na === nb) return true
  const pa = prefixOf(na)
  const pb = prefixOf(nb)
  const aGlobbed = na !== pa
  const bGlobbed = nb !== pb
  if (!aGlobbed && !bGlobbed) return false // exact-vs-exact handled by na === nb
  if (!aGlobbed && nb === pb) return na === pb || na.startsWith(pb + "/") // exact vs glob prefix
  if (!bGlobbed && na === pa) return nb === pa || nb.startsWith(pa + "/")
  // both globbed (or one globbed): overlap when prefixes nest or equal
  return pa === pb || pa.startsWith(pb + "/") || pb.startsWith(pa + "/")
}

export function plan(repos) {
  const input = Array.isArray(repos) ? repos : []
  const warnings = []

  // Normalize and validate entries; skip invalid ones with warnings.
  const seen = new Map()
  const duplicatePaths = []
  const list = []
  for (const raw of input) {
    if (raw === null || typeof raw !== "object") {
      warnings.push(`invalid repo entry skipped: ${JSON.stringify(raw)}`)
      continue
    }
    if (!isNonEmptyString(raw.path)) {
      warnings.push(`invalid repo entry skipped (missing/empty path): ${JSON.stringify(raw)}`)
      continue
    }
    const path = raw.path.trim()
    if (seen.has(path)) {
      duplicatePaths.push(path)
      warnings.push(`duplicate repo path ignored (kept first declaration): ${path}`)
      continue
    }
    seen.set(path, raw)
    const dependsOn = cleanList(raw.dependsOn, "dependsOn", warnings)
    const owns = cleanList(raw.owns, "owns", warnings)
    list.push({ path, role: isNonEmptyString(raw.role) ? raw.role.trim() : "unknown", purpose: typeof raw.purpose === "string" ? raw.purpose : "", dependsOn, owns })
  }

  const byPath = new Map(list.map((r) => [r.path, r]))

  // Unknown dependencies are reported honestly, never guessed.
  for (const r of list) {
    for (const dep of r.dependsOn) {
      if (!byPath.has(dep)) warnings.push(`unknown dependency ${dep} of ${r.path} — not declared in repos`)
    }
  }

  // Cycles (including self-cycles): iterative DFS colors.
  const WHITE = 0, GRAY = 1, BLACK = 2
  const color = new Map(list.map((r) => [r.path, WHITE]))
  const cycles = []
  const stack = []
  const visit = (node) => {
    color.set(node, GRAY)
    stack.push(node)
    for (const dep of byPath.get(node).dependsOn) {
      if (!byPath.has(dep)) continue // unknown dependency reported above
      const c = color.get(dep)
      if (c === GRAY) {
        const i = stack.indexOf(dep)
        cycles.push([...stack.slice(i), dep])
      } else if (c === WHITE) {
        visit(dep)
      }
    }
    color.set(node, BLACK)
    stack.pop()
  }
  for (const r of list) if (color.get(r.path) === WHITE) visit(r.path)

  // Waves: longest-path over real dependencies. Self-edges are pruned so a
  // self-cycle does not fabricate a depth; the cycle is still reported above.
  const depth = new Map()
  const computing = new Set()
  const compute = (p) => {
    if (depth.has(p)) return depth.get(p)
    if (computing.has(p)) return 0 // cycle guard: treat back-edge as 0
    const r = byPath.get(p)
    if (!r) return 0
    computing.add(p)
    let d = 0
    for (const dep of r.dependsOn) {
      if (dep === p) continue // self-edge — no positional effect
      if (byPath.has(dep)) d = Math.max(d, compute(dep) + 1)
    }
    computing.delete(p)
    depth.set(p, d)
    return d
  }
  for (const r of list) compute(r.path)

  // Compact layers: no empty waves, regardless of cycles.
  const waveMap = new Map()
  for (const r of list) {
    const d = depth.get(r.path)
    if (!waveMap.has(d)) waveMap.set(d, [])
    waveMap.get(d).push(r.path)
  }
  const sorted = [...waveMap.keys()].sort((a, b) => a - b)
  const waves = sorted.map((d) => waveMap.get(d))
  const waveIndex = new Map()
  sorted.forEach((d, i) => waveMap.get(d).forEach((p) => waveIndex.set(p, i)))

  // Shared-file ownership with glob-aware overlap.
  const files = [] // { file, repo }
  for (const r of list) for (const f of r.owns) files.push({ file: f, repo: r.path })
  const sharedFiles = []
  for (let i = 0; i < files.length; i++) {
    for (let j = i + 1; j < files.length; j++) {
      if (files[i].repo === files[j].repo) continue // same repo declaring twice — not shared across repos
      if (patternsOverlap(files[i].file, files[j].file)) {
        const key = [files[i].file, files[j].file].sort().join("|")
        if (!sharedFiles.find((s) => s.key === key)) {
          const repos = new Set([files[i].repo, files[j].repo])
          sharedFiles.push({ key, file: files[i].file, files: [files[i].file, files[j].file].sort(), repos: [...repos].sort() })
        }
      }
    }
  }

  const rows = list.map((r) => ({
    path: r.path,
    role: r.role,
    wave: waveIndex.get(r.path) ?? 0,
    position: (waves[waveIndex.get(r.path) ?? 0]?.indexOf(r.path) ?? -1) + 1,
  }))
  return { waves, cycles, sharedFiles, rows, duplicatePaths, warnings }
}

export function formatPlan(result) {
  const lines = []
  result.waves.forEach((wave, i) => lines.push(`Wave ${i + 1}: ${wave.join(", ")}`))
  for (const c of result.cycles) lines.push(`cycle warning: ${c.join(" -> ")}`)
  for (const s of result.sharedFiles) lines.push(`shared-file warning: ${s.files.join(" / ")} declared by ${s.repos.join(", ")}`)
  for (const w of result.warnings ?? []) lines.push(w)
  for (const row of result.rows) lines.push(`  ${row.path} — role: ${row.role}, wave ${row.wave + 1} (position ${row.position})`)
  return lines.join("\n")
}
