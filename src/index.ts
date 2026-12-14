import { readFile, readdir } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"

// Minimal structural types for the plugin runtime context (no SDK dependency).
interface SkillContent {
  id: string
  name: string
  description: string
  path: string
  content: string
}
interface Ctx {
  location: { directory: string }
  skill: { transform(cb: (editor: any) => unknown): Promise<unknown> }
  agent: { transform(cb: (editor: { update(id: string, fn: (agent: any) => void): void }) => unknown): Promise<unknown> }
  command: { transform(cb: (editor: { add(definition: any): void }) => unknown): Promise<unknown> }
  session: { prompt(input: any): Promise<unknown> }
}

const skillsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "skills")

async function readSkill(dir: string): Promise<SkillContent> {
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

export default {
  id: "teamwork",
  async setup(ctx: Ctx) {
    const dirs = (await readdir(skillsDir, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort()

    const skills = await Promise.all(dirs.map(readSkill))

    await ctx.skill.transform((editor) => {
      for (const skill of skills) {
        editor.add({
          id: skill.id,
          name: skill.name,
          description: skill.description,
          path: skill.path,
          content: skill.content,
        })
      }
    })

    await ctx.agent.transform((editor) => {
      editor.update("teamwork-worker", (agent) => {
        agent.description = "Role worker for teamwork assignments"
        agent.mode = "subagent"
        agent.system = "You are a teamwork role worker. Read your assigned role skill and brief; work only within your assigned stage, scope, repository, and file ownership; follow the local commit policy for code changes. Never spawn agents, change stages, or edit .teamwork/state.md. Return the compact handoff report with structured verification blocks."
      })

      editor.update("repo-orchestrator", (agent) => {
        agent.description = "Per-repo orchestrator for teamwork multi-repo projects"
        agent.mode = "subagent"
        agent.system = "You are a per-repo orchestrator for a teamwork multi-repo project. You own one repository, not the project. Read your repo brief and the role skills it names; spawn teamwork-worker subagents for your repository; enforce per-repo file ownership and the local commit policy (including exclusive staging/commit slot within the repository); report outcomes, evidence, and blockers back up with structured verification blocks. Never spawn other orchestrators, edit .teamwork/state.md, approve stage transitions, or write outside your repo. Never silently finish; escalate blockers to the top-level orchestrator."
        agent.permissions = [
          { action: "subagent", resource: "repo-orchestrator", effect: "deny" },
        ]
      })
    })

    await ctx.command.transform((editor) => {
      editor.add({
        name: "tw",
        description: "Show current teamwork state",
        execute: async ({ sessionID, prompt, delivery }: any) => {
          let text = "No .teamwork/state.md found in the current project."
          try {
            const state = await readFile(path.join(ctx.location.directory, ".teamwork", "state.md"), "utf8")
            text = `Current teamwork state (.teamwork/state.md):\n\n${state}`
          } catch {
            // no state file — keep the placeholder
          }
          await ctx.session.prompt({ ...prompt, sessionID, text, delivery })
        },
      })
    })
  },
}
