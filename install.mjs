#!/usr/bin/env node
// Cross-CLI installer for teamwork. Zero-dependency, Node >=20.
// Usage: node install.mjs --client <claude|codex|gemini|cursor>
import { cp, mkdir, readFile, readdir, writeFile, access } from "node:fs/promises"
import { pathToFileURL } from "node:url"
import path from "node:path"
import { AGENTS, TW_COMMAND, skillsDir, repoRoot } from "./src/shared-content.mjs"

const args = process.argv.slice(2)
const clientIdx = args.indexOf("--client")
const client = clientIdx !== -1 ? args[clientIdx + 1] : null
if (!client || !["claude", "codex", "gemini", "cursor", "kilo"].includes(client)) {
  console.error("Usage: node install.mjs --client <claude|codex|gemini|cursor|kilo>")
  process.exit(1)
}
const cwd = process.cwd()
const begin = "<!-- teamwork:begin -->"
const end = "<!-- teamwork:end -->"

async function copySkills(destDir) {
  const dirs = await readdir(skillsDir, { withFileTypes: true })
  const dest = path.join(cwd, destDir)
  await mkdir(dest, { recursive: true })
  for (const entry of dirs) {
    if (!entry.isDirectory()) continue
    await mkdir(path.join(dest, entry.name), { recursive: true })
    await cp(path.join(skillsDir, entry.name, "SKILL.md"), path.join(dest, entry.name, "SKILL.md"))
  }
  return dirs.filter((d) => d.isDirectory()).length
}

function instructionBlock({ markers = true } = {}) {
  const lines = [
    "## teamwork",
    "",
    "This project uses the `teamwork` SDLC skill set: a coordinated, stage-gated flow with user approval at every stage boundary. The coordinator is the main agent; role workers (teamwork-worker) and one repo-orchestrator per repo (multi-repo projects) do the work.",
    "",
    "- **Role routing**: read the relevant skill before delegating; each role skill is self-contained and is copied into the client's skills directory.",
    "- **State**: read `.teamwork/state.md` in the current project and report its contents when asked to show teamwork state.",
    "- **Honest limitation**: this client has no OpenCode-style permission model — the nested-orchestrator deny and the local (exclusive) commit slot are prompt discipline, not enforced. Follow them carefully.",
  ]
  return markers ? [begin, ...lines, end].join("\n") : lines.join("\n")
}

async function markerAppend(file, block) {
  let existing = ""
  try {
    existing = await readFile(file, "utf8")
  } catch { /* new file */ }
  const beginIdx = existing.indexOf(begin)
  const endIdx = existing.indexOf(end)
  if (beginIdx !== -1 && endIdx !== -1 && endIdx > beginIdx) {
    const next = existing.slice(0, beginIdx) + block + existing.slice(endIdx + end.length)
    await writeFile(file, next, "utf8")
    return "updated"
  }
  const sep = existing && !existing.endsWith("\n") ? "\n\n" : (existing ? "\n\n" : "")
  await writeFile(file, existing + sep + block + "\n", "utf8")
  return "created"
}

async function copySharedPrompt(agentName, tomlPath) {
  const def = AGENTS[agentName]
  const toml = [
    `name = "${agentName}"`,
    `description = "${def.description}"`,
    "developer_instructions = \"\"\"",
    def.system,
    "\"\"\"",
    "",
  ].join("\n")
  await mkdir(path.dirname(tomlPath), { recursive: true })
  await writeFile(tomlPath, toml, "utf8")
}

async function reportState() {
  try {
    const state = await readFile(path.join(cwd, ".teamwork", "state.md"), "utf8")
    console.log("Current teamwork state (.teamwork/state.md):\n", state)
  } catch {
    console.log("No .teamwork/state.md found in the current project.")
  }
}

if (client === "claude") {
  const n = await copySkills(".claude/skills")
  const cmdDir = path.join(cwd, ".claude", "commands")
  await mkdir(cmdDir, { recursive: true })
  await writeFile(path.join(cmdDir, "tw.md"), `---\ndescription: ${TW_COMMAND.description}\n---\n\n${TW_COMMAND.template}\n`, "utf8")
  console.log(`Installed teamwork for Claude Code: ${n} skills -> .claude/skills/, /tw -> .claude/commands/tw.md`)
  await reportState()
  console.log("Reload: restart Claude Code or run /reload so the skills and /tw command are picked up.")
} else if (client === "codex") {
  await markerAppend(path.join(cwd, "AGENTS.md"), instructionBlock())
  const n = await copySkills(".codex/skills")
  for (const name of Object.keys(AGENTS)) {
    await copySharedPrompt(name, path.join(cwd, ".codex", "agents", `${name}.toml`))
  }
  console.log(`Installed teamwork for Codex: ${n} skills -> .codex/skills/, 2 agents -> .codex/agents/, AGENTS.md updated`)
  console.log("Reload: restart Codex (or start a new session) so AGENTS.md and .codex/agents are picked up.")
} else if (client === "gemini") {
  await markerAppend(path.join(cwd, "GEMINI.md"), instructionBlock())
  const n = await copySkills(".gemini/skills")
  console.log(`Installed teamwork for Gemini CLI: ${n} skills -> .gemini/skills/, GEMINI.md updated`)
  console.log("Reload: run /memory refresh (or restart Gemini CLI) so GEMINI.md is picked up.")
} else if (client === "kilo") {
  const pluginDir = path.join(cwd, ".kilo", "plugin")
  await mkdir(pluginDir, { recursive: true })
  const pluginFile = path.join(pluginDir, "teamwork.ts")
  const entry = path.join(repoRoot, "src", "kilo.ts")
  await writeFile(pluginFile,
    "// Generated by teamwork installer — forwards to the local checkout (no npm package).\n" +
    `import def from ${JSON.stringify(pathToFileURL(entry).href)}\nexport default def\n`, "utf8")
  console.log(`Installed teamwork for Kilo Code: .kilo/plugin/teamwork.ts -> ${entry}`)
  console.log("Reload: restart Kilo Code (or run /reload) so the plugin is picked up.")
} else if (client === "cursor") {
  const rulesFile = path.join(cwd, ".cursor", "rules", "teamwork.md")
  let existing = ""
  try {
    existing = await readFile(rulesFile, "utf8")
  } catch { /* new file */ }
  const beginIdx = existing.indexOf(begin)
  const endIdx = existing.indexOf(end)
  const hasValidBlock = beginIdx !== -1 && endIdx !== -1 && endIdx > beginIdx
  if (existing && !hasValidBlock) {
    // Existing user-owned file with no valid teamwork marker block — never overwrite.
    console.error(`Refusing to overwrite ${rulesFile}: it exists and is not installer-owned. ` +
      "Remove it or rename it, then re-run the installer.")
    process.exit(1)
  }
  await mkdir(path.dirname(rulesFile), { recursive: true })
  if (existing) {
    await markerAppend(rulesFile, instructionBlock())
    console.log(`Updated teamwork Cursor rules: .cursor/rules/teamwork.md in place`)
  } else {
    await writeFile(rulesFile, instructionBlock() + "\n", "utf8")
    console.log(`Installed teamwork for Cursor: .cursor/rules/teamwork.md`)
  }
  const n = await copySkills(".cursor/skills")
  console.log(`Installed teamwork for Cursor: .cursor/rules/teamwork.md + ${n} skills -> .cursor/skills/`)
  console.log("Reload: restart Cursor (or reload the window) so .cursor/rules/teamwork.md is picked up.")
}
