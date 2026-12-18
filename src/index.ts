import { AGENTS, TW_COMMAND, listSkillDirs, readSkill } from "./shared.ts"
import { runTw } from "./commands.mjs"

// Minimal structural types for the plugin runtime context (no SDK dependency).
interface Ctx {
  location: { directory: string }
  skill: { transform(cb: (editor: any) => unknown): Promise<unknown> }
  agent: { transform(cb: (editor: { update(id: string, fn: (agent: any) => void): void }) => unknown): Promise<unknown> }
  command: { transform(cb: (editor: { add(definition: any): void }) => unknown): Promise<unknown> }
  session: { prompt(input: any): Promise<unknown> }
}

// Best-effort extraction of a subcommand from the prompt object. The OpenCode
// prompt.text argument shape is unverified; when no subcommand is found the
// command falls back to status and subcommand guidance stays prompt-only.
export function extractArgv(prompt) {
  const raw = typeof prompt?.arguments === "string" ? prompt.arguments
    : typeof prompt?.text === "string" ? prompt.text
    : typeof prompt?.input === "string" ? prompt.input
    : ""
  const tokens = raw.split(/\s+/).filter(Boolean)
  const idx = tokens.findIndex((t) => ["status", "resume", "trace", "history"].includes(t.toLowerCase()))
  if (idx === -1) return []
  return tokens.slice(idx)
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
        execute: async ({ sessionID, prompt, delivery, ...rest }: any) => {
          const argv = extractArgv(prompt)
          const text = argv.length ? await runTw(ctx.location.directory, argv) : await runTw(ctx.location.directory, [])
          await ctx.session.prompt({ ...prompt, sessionID, text, delivery, ...rest })
        },
      })
    })
}

export default {
  id: "teamwork",
  setup: setupTeamwork,
}
