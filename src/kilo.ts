import { AGENTS, TW_COMMAND, skillsDir } from "./shared.ts"
import { setupTeamwork } from "./index.ts"

// Kilo Code plugin entrypoint. Shares the skills/ directory and agent definitions
// with the OpenCode entrypoint (src/index.ts). No live verification inside Kilo is
// done in this step; the config-hook shape follows Kilo's official docs.
export default {
  id: "teamwork",
  // OpenCode 2.2+ resolves exports["./server"] first and requires
  // default-exported { id, setup }; Kilo reads only id + server.
  async setup(ctx: Parameters<typeof setupTeamwork>[0]) {
    return setupTeamwork(ctx)
  },
  async server() {
    return {
      config: async (config: any) => {
        config.agent = config.agent ?? {}
        config.agent["teamwork-worker"] = {
          description: AGENTS["teamwork-worker"].description,
          mode: AGENTS["teamwork-worker"].mode,
          prompt: AGENTS["teamwork-worker"].system,
        }
        // shortcut: nested-orchestrator deny not expressible in Kilo AgentConfig; nested spawn still possible via prompt discipline
        config.agent["repo-orchestrator"] = {
          description: AGENTS["repo-orchestrator"].description,
          mode: AGENTS["repo-orchestrator"].mode,
          prompt: AGENTS["repo-orchestrator"].system,
        }

        config.command = config.command ?? {}
        config.command.tw = {
          template: TW_COMMAND.template,
          description: TW_COMMAND.description,
        }

        // Kilo has no typed skills field in the config schema; add it loosely.
        config.skills = { ...(config.skills ?? {}), paths: [...(config.skills?.paths ?? []), skillsDir] }
      },
    }
  },
}
