# Platform Packages

Platform packages implement the target architecture described in
[`architecture/PLAN/`](../../architecture/PLAN/README.md): the task-centric
AI engineering platform (verified engineering tasks, not model calls).

These packages are the platform's contracts, domain model, and ports. They are
`private` and `internal` until their APIs stabilize — see ADR-010 and
`architecture/REFACTORING_PLAN.md`.

## Layout

| Directory            | Package                                   | Purpose                                                       |
| -------------------- | ----------------------------------------- | ------------------------------------------------------------- |
| `contracts`          | `@ai-toolkit/platform-contracts`          | Versioned API/event/agent/evidence schemas                    |
| `domain`             | `@ai-toolkit/platform-domain`             | Task state machine, entities, invariants                      |
| `repo-index`         | `@ai-toolkit/platform-repo-index`         | File/symbol/import/package/test indexes bound to a commit SHA |
| `architecture-graph` | `@ai-toolkit/platform-architecture-graph` | Typed graph nodes/edges with provenance + queries             |
| `context-engine`     | `@ai-toolkit/platform-context-engine`     | Provenance-bound context pack assembly                        |
| `model-router`       | `@ai-toolkit/platform-model-router`       | Capability/risk/privacy/cost-aware model selection            |
| `model-adapters`     | `@ai-toolkit/platform-model-adapters`     | `ModelPort`: fake adapter + real `LanguageModelV3` adapter   |
| `tool-registry`      | `@ai-toolkit/platform-tool-registry`      | Capability registry + policy broker (decision log)            |
| `agent-runtime`      | `@ai-toolkit/platform-agent-runtime`      | Bounded `AgentAssignment` loop with budget enforcement        |
| `agent-planner`      | `@ai-toolkit/platform-agent-planner`      | Plan DAG types, validation, heuristic planner                 |
| `workflow`           | `@ai-toolkit/platform-workflow`           | Workflow port + in-memory cursor-resumable engine             |
| `sandbox`            | `@ai-toolkit/platform-sandbox`            | `WorkspacePort`: git-worktree + container (Docker) backends   |
| `workspace-tools`    | `@ai-toolkit/platform-workspace-tools`    | Built-in fs/shell capabilities scoped to a workspace          |
| `agent-evals`        | `@ai-toolkit/platform-agent-evals`        | Eval suite runner: pass rate, safety, usage/cost metrics      |

Deployable services live in `services/` (e.g. `repository-indexer`,
`control-plane`, `workflow-worker`, `verification-service`, `publisher`);
apps in `apps/`.

Platform packages must not import provider SDKs, web frameworks, or database
clients — infrastructure adapters implement ports declared here (see
`architecture/PLAN/architecture/02-monorepo-blueprint.md` §4).
