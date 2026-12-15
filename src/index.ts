import { readFile } from "node:fs/promises"
import path from "node:path"
import { AGENTS, TW_COMMAND, listSkillDirs, readSkill } from "./shared.ts"

// Minimal structural types for the plugin runtime context (no SDK dependency).
interface Ctx {
  location: { directory: string }
  skill: { transform(cb: (editor: any) => unknown): Promise<unknown> }
  agent: { transform(cb: (editor: { update(id: string, fn: (agent: any) => void): void }) => unknown): Promise<unknown> }
  command: { transform(cb: (editor: { add(definition: any): void }) => unknown): Promise<unknown> }
  session: { prompt(input: any): Promise<unknown> }
}

export async function setupTeamwork(ctx: Ctx) {
    const dirs = await listSkillDirs()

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
      for (const [name, def] of Object.entries(AGENTS)) {
        editor.update(name, (agent) => {
          agent.description = def.description
          agent.mode = def.mode
          agent.system = def.system
        })
      }
      editor.update("repo-orchestrator", (agent) => {
        agent.permissions = [
          { action: "subagent", resource: "repo-orchestrator", effect: "deny" },
        ]
      })
    })

    await ctx.command.transform((editor) => {
      editor.add({
        name: TW_COMMAND.name,
        description: TW_COMMAND.description,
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
}

export default {
  id: "teamwork",
  setup: setupTeamwork,
}
