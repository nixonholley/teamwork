# Lifecycle stages and gates

Use the stages as an iterative workflow, entering where the supplied project needs work. Keep outputs proportional to the task and reuse established project documentation. A small fix does not require seven new documents. Use only roles relevant to the stage and project; omit UI/UX work for projects without an interface.

| Stage | Typical roles | Reviewable output and exit evidence |
|---|---|---|
| Planning and feasibility | Product owner, project manager, architect | Objective, scope, constraints, feasibility risks, dependencies, achievable sequence, and intended endpoint. Mark estimates and assumptions explicitly. |
| Requirements | Business analyst, product owner, UX designer | Functional requirements in EARS syntax (stable IDs, one testable statement per requirement), business rules, relevant quality constraints, acceptance criteria (traced to requirement IDs), and unresolved decisions. |
| System design | Architect, UI designer, UX designer, team lead | Architecture and interface contracts plus relevant journeys, component states, data changes, and migration considerations. Explain consequential alternatives. |
| Development | Developers, team lead | Integrated implementation, focused checks and review evidence, and traceability to accepted requirements and design. |
| Testing | Testers, QA engineer, developers | Executed verification results, reproducible defects, regression evidence, and explicit limits on coverage or environment. |
| Deployment | Team lead, developers, QA engineer | Target-specific release preparation, required configuration and migration steps, rollback/recovery approach, and smoke-check results when deployment is authorized and performed. |
| Maintenance | Roles selected for the issue | Reproduced issue or requested improvement, scoped change, verification, and updated operational guidance where needed. |

In multi-repo projects, a stage gate is the whole project's gate: it covers every repo's deliverables in that stage, and the gate summary names the repo(s) each check covers. Cross-repo dependencies (e.g. infra before app) are still sequential within the stage unless the work is disjoint.

Before leaving any stage, the coordinator summarizes the output, actual checks, open issues, and proposed next stage, then waits for explicit approval. Do not have workers prepare later-stage artifacts while that gate is pending. Within testing, reproduction, defect correction within the accepted design, and re-verification may form one approved testing assignment; a material redesign or scope change returns through a user gate.

Distinguish readiness to release from a completed release. If the agreed endpoint is tested code, finish there. If deployment is requested but target, credentials, or authorization are missing, prepare what is possible and record the specific dependency. Do not claim smoke checks ran when they did not.

On maintenance entry, inspect existing behavior and production evidence before proposing a fix. A larger enhancement may return to requirements or design after approval. Finish the requested issue; do not establish scheduled or continuing monitoring without a request.
