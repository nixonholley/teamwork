---
name: overnight
description: "Run the teamwork SDLC with user input only at requirements and design; everything else runs ungated. Use for unattended (overnight) delivery of a well-scoped feature, with gates at requirements and design only."
---

# Overnight

Use [teamwork](../teamwork/SKILL.md) as the base, with one changed approval policy. Everything in the teamwork skill applies — role routing, multi-repo shape, file ownership, handoffs, commits, and state — except the gate policy below.

## Flow

```mermaid
flowchart TD
    A[Intake + planning] --> R[Requirements]
    R -->|gate: deliverables + checks + open issues| U((You))
    U -->|approve| D[Design]
    D -->|gate: deliverables + checks + open issues| U
    U -->|approve| DEV[Development]
    DEV --> T[Testing]
    T --> E[Endgame: state.md + compact report]
    DEV -.->|external action or hard blocker| U
    T -.->|external action or hard blocker| U
```

Only the two ⏸ gates wait for you. Everything after design approval runs coordinator-decided; the dashed edges are the only ways the run stops early.

## Approval policy

- **Intake and planning**: behave as intake in teamwork. Present the proposed entry stage and walk through intake; this is not a gate.
- **Requirements and design**: pause for explicit user approval at each. Same as teamwork — deliverables, checks, open issues, proposed next stage — and do not start downstream work while awaiting the user.
- **After design approval**: run through development, testing, and any other remaining stages without further user gates. The coordinator decides stage sequencing, role assignment, and in-stage corrections, and logs each decision in `.teamwork/state.md` so the run is reviewable later.

## Safety boundaries (still stop and wait for input)

Do not proceed past these without explicit user input, even after design approval:

- **External actions**: deployment, publishing, merging, pushing, messaging others, or any action with an external effect. Prepare reviewable artifacts and record the specific dependency (target, credentials, authorization) in state; do not execute.
- **Hard blockers**: any need for a decision that is not reasonably covered by the approved requirements and design — e.g. a material scope change, or the design proving wrong in a way that invalidates the approved architecture, or a required role blocked with no new evidence after one retry. Log the reason in state and stop. This is not a stage gate; it is the limit of unattended authority.
- **Endpoint**: finish at the agreed endpoint (e.g. tested code) and report; do not extend into maintenance, re-runs, or polish.

A rollback trigger that leaves the run inside the approved design but changes agreed scope still stops at the first decision after it — log it in state and surface it in the final report. Ordinary tradeoffs, small defects, and re-verification stay in-stage.

## State

`.teamwork/state.md` records the same gate records as teamwork. For post-design stages, record each stage advance as a coordinator-decided gate record with `approved by: overnight coordinator`, stage, scope, baseline revision, and an "invalidated because" field — the run is reviewable later. Record every artifact produced, verification commands and exit codes actually run, open issues, and the final endpoint status. A claim without evidence is not a passed check.

## Handoff

Return a compact report: delivered artifacts, meaningfully verified checks, anything that could not be completed unattended (deployment, external actions, hard blockers), and the specific approval needed to proceed.
