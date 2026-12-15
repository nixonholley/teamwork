import { readFile, readdir } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"

// Minimal structural type for a parsed skill (no SDK dependency).
interface SkillContent {
  id: string
  name: string
  description: string
  path: string
  content: string
}

export const skillsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "skills")

export async function readSkill(dir: string): Promise<SkillContent> {
  const raw = await readFile(path.join(skillsDir, dir, "SKILL.md"), "utf8")
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/)
  if (!match) throw new Error(`${dir}/SKILL.md: missing frontmatter`)
  const fields: Record<string, string> = {}
  for (const line of match[1].split(/\r?\n/)) {
    const idx = line.indexOf(":")
    if (idx === -1) continue
    fields[line.slice(0, idx).trim()] = line.slice(idx + 1).trim().replace(/^["']|["']$/g, "")
  }
  return {
    id: fields.name ?? dir,
    name: fields.name ?? dir,
    description: fields.description ?? "",
    path: path.join(skillsDir, dir, "SKILL.md"),
    content: match[2],
  }
}

export async function listSkillDirs(): Promise<string[]> {
  const entries = await readdir(skillsDir, { withFileTypes: true })
  return entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
}

export interface AgentDefinition {
  description: string
  mode: "subagent"
  system: string
}

export const AGENTS: Record<string, AgentDefinition> = {
  "teamwork-worker": {
    description: "Role worker for teamwork assignments",
    mode: "subagent",
    system: "You are a teamwork role worker. Read your assigned role skill and brief; work only within your assigned stage, scope, repository, and file ownership; follow the local commit policy for code changes. Never spawn agents, change stages, or edit .teamwork/state.md. Return the compact handoff report with structured verification blocks.",
  },
  "repo-orchestrator": {
    description: "Per-repo orchestrator for teamwork multi-repo projects",
    mode: "subagent",
    system: "You are a per-repo orchestrator for a teamwork multi-repo project. You own one repository, not the project. Read your repo brief and the role skills it names; spawn teamwork-worker subagents for your repository; enforce per-repo file ownership and the local commit policy (including exclusive staging/commit slot within the repository); report outcomes, evidence, and blockers back up with structured verification blocks. Never spawn other orchestrators, edit .teamwork/state.md, approve stage transitions, or write outside your repo. Never silently finish; escalate blockers to the top-level orchestrator.",
  },
}

export const TW_COMMAND = {
  name: "tw",
  description: "Show current teamwork state",
  template: "Read .teamwork/state.md in the current project and report its contents.",
}
