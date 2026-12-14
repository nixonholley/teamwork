# Coordinator gate checklist

Run this at every stage boundary before yielding the floor to the user. Omit only the sections that are genuinely empty.

- [ ] Repo orchestrator reports accounted for: every repo's compact outcome, artifact paths, and verification blocks re-read before judging the gate.
- [ ] Deliverables recorded: paths and revision/commit hashes for completed work, naming the repo each covers.
- [ ] Checks claimed carried a structured verification block (command, exit code, result, time), per repo; coordinator re-ran or skimmed representative output for code-writing handoffs.
- [ ] Independent verification of code commits: each commit contains only the intended contribution; no stray or user changes included.
- [ ] Approval history: a gate record appended in state (stage, scope, baseline revision); any invalidated earlier approval annotated with the reason and revision that invalidated it.
- [ ] State refreshed: re-read `.teamwork/state.md` first, then merged (endgame endpoint, current stage, assignments, blockers, next action). No other objective or record was overwritten.
- [ ] Open issues and unverified assumptions listed, with who resolves them and by when.
- [ ] Proposed next stage and scope named explicitly, waiting for the user's approval — nothing downstream started.
- [ ] If the work discovered a material design/requirement/scope change, it is logged as a rollback with the reason, and the earlier gate is re-opened instead of being worked around.
- [ ] If anything blocks final completion, the specific dependency is recorded; do not report the stage passed while acceptance criteria are unverified.
