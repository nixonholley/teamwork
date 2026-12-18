// Pure dependency graph planner for multi-repo projects (REQ-005). No /tw plan subcommand.
// plan(repos) -> { waves, cycles, sharedFiles, rows }
// Each repo: { path, role, purpose, dependsOn: [paths], owns: [files] }

export function plan(repos) {
  const list = (Array.isArray(repos) ? repos : []).map((r) => ({
    path: r.path,
    role: r.role,
    purpose: r.purpose ?? "",
    dependsOn: Array.isArray(r.dependsOn) ? r.dependsOn : [],
    owns: Array.isArray(r.owns) ? r.owns : [],
  }))
  const byPath = new Map(list.map((r) => [r.path, r]))

  // Cycles: iterative DFS colors.
  const WHITE = 0, GRAY = 1, BLACK = 2
  const color = new Map(list.map((r) => [r.path, WHITE]))
  const cycles = []
  const stack = []
  const visit = (node) => {
    color.set(node, GRAY)
    stack.push(node)
    for (const dep of byPath.get(node).dependsOn) {
      if (!byPath.has(dep)) continue // unknown dependency reported elsewhere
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

  // Waves: dependency-ordered layers (longest-path). Unknown/missing deps treated as 0-depth.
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
      if (byPath.has(dep)) d = Math.max(d, compute(dep) + 1)
    }
    computing.delete(p)
    depth.set(p, d)
    return d
  }
  for (const r of list) compute(r.path)
  const waveMap = new Map()
  for (const r of list) {
    const d = depth.get(r.path)
    if (!waveMap.has(d)) waveMap.set(d, [])
    waveMap.get(d).push(r.path)
  }
  const waves = []
  for (const d of [...waveMap.keys()].sort((a, b) => a - b)) waves[d] = waveMap.get(d)
  for (let i = 0; i < waves.length; i++) if (!waves[i]) waves[i] = []

  // Shared-file ownership.
  const ownsMap = new Map()
  for (const r of list) for (const f of r.owns) {
    if (!ownsMap.has(f)) ownsMap.set(f, [])
    ownsMap.get(f).push(r.path)
  }
  const sharedFiles = [...ownsMap.entries()].filter(([, paths]) => paths.length > 1).map(([file, paths]) => ({ file, repos: paths }))

  const rows = list.map((r) => ({ path: r.path, role: r.role, wave: depth.get(r.path), position: (waves[depth.get(r.path)] ?? []).indexOf(r.path) + 1 }))
  return { waves, cycles, sharedFiles, rows }
}

export function formatPlan(result) {
  const lines = []
  result.waves.forEach((wave, i) => lines.push(`Wave ${i + 1}: ${wave.join(", ")}`))
  for (const c of result.cycles) lines.push(`cycle warning: ${c.join(" -> ")}`)
  for (const s of result.sharedFiles) lines.push(`shared-file warning: ${s.file} declared by ${s.repos.join(", ")}`)
  for (const row of result.rows) lines.push(`  ${row.path} — role: ${row.role}, wave ${row.wave + 1} (position ${row.position})`)
  return lines.join("\n")
}
