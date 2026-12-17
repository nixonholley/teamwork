---
name: teamwork-config
description: "Configure teamwork: override the plugin-registered worker and repo-orchestrator agent defaults (model, steps, permissions, etc.) via OpenCode config; use when setting up or changing worker model or teamwork setup."
---

# Teamwork Config

Use this skill to change how teamwork agents behave **without editing the plugin source**. The plugin registers two agents as its defaults; this skill shows how to override them in user config.

## What the plugin ships (defaults)

Registered by the plugin on startup (`opencode.json` `plugins: ["github:nixonholley/teamwork"]`):

| Agent | Defaults set by the plugin |
|---|---|
| `teamwork-worker` | description, `mode: subagent`, system prompt |
| `repo-orchestrator` | description, `mode: subagent`, system prompt, nested-orchestrator deny permission (`subagent` → `repo-orchestrator`, effect `deny`) |

Not set by the plugin, so freely overridable: **the model**, **steps**, **permissions**, **hidden/color**, **description/system**, and the **custom worker agent** choice. A subagent with no configured model inherits the parent session's model. The plugin source (`src/shared.ts` / `AGENTS`) is only the baseline — don't edit it to set per-user choices; override in config.

## Where to edit

User config wins over plugin defaults (later scalars replace earlier; permission rules append in order):

- **Global** (all projects): `~/.config/opencode/opencode.json` — top-level `"agents"` object.
- **Project**: `.opencode/opencode.json` or Markdown agent files in `.opencode/agents/<name>.md`.
- Both merge; project-level wins.

## Knobs and how

JSONC:

```jsonc
{
  "agents": {
    "teamwork-worker": {
      "model": "provider/model#variant",
      "steps": 30,
      "color": "#ff6b6b"
    },
    "repo-orchestrator": {
      "model": "provider/model"
    }
  }
}
```

Markdown agent file (`.opencode/agents/teamwork-worker.md`):

```md
---
description: Role worker for teamwork assignments
mode: subagent
model: provider/model#variant
steps: 30
---

Replace or extend the shipped system prompt here if desired. Keep the role-worker contract: work only within the assigned stage, scope, repository, and file ownership; never spawn agents; never edit `.teamwork/state.md`; end with a structured handoff report.
```

- **model** — `provider/model` with optional `#variant` (e.g. `anthropic/claude-sonnet-5-5#high`). Browse what's available with `opencode models`. Omit it to inherit the session model.
- **steps** — positive max model steps before the agent must summarize in text.
- **hidden** — `true` removes the agent from listings/discovery.
- **color** — six-digit hex to set the agent's UI color.
- **permissions** — ordered rules appended after the plugin's; last match wins (e.g. add `{ "action": "subagent", "resource": "*", "effect": "deny" }` to keep a custom worker spawn-proof).
- **disabled** — removes the agent at config-load time.

## Choosing a custom worker agent instead of the plugin default

Add your own agent, e.g. `teamwork-worker-claude`, in `.opencode/agents/teamwork-worker-claude.md` or the global `opencode.json`, with `mode: subagent`. When teamwork spawns workers, the role brief must name that agent — the coordinator uses the agent the user configured for teamwork, falling back to the plugin's `teamwork-worker` when no worker agent is configured. The agent must keep the worker contract (below) or gates can't be verified.

## Not knobs

- Anything shipped **in the plugin source** (`AGENTS` in `src/shared.ts`: descriptions and system prompts) — change by editing the plugin and publishing a version, not via user config.
- Default model behavior — without a `model` entry, workers run on the parent session's model. Set one explicitly or accept that.

## Verify

1. Restart the client (or `/reload`) so config loads.
2. Confirm the agents still register (no config errors in the client) and the custom worker shows in the subagent catalog if configured.
3. If a change doesn't take effect, check the merged file (`agents.teamwork-worker` JSONC or `.opencode/agents/teamwork-worker.md`) and confirm the client picked it up.

## Workflow

1. Decide what you want to change: model, steps, permissions, custom worker agent, or shipped defaults (→ plugin source, out of scope here).
2. Pick where it lives: global vs project-level.
3. Edit the config (JSONC `agents` entry or Markdown agent file).
4. Restart or `/reload`; confirm registering.
5. Report what changed; do not write `.teamwork/state.md` or change orchestrator behavior as part of a config tweak.
