# Delivery Roadmap and Exit Criteria

## Delivery strategy

Deliver one complete and safe vertical slice before broadening the platform. Each phase ends with observable acceptance criteria and an explicit decision to proceed, revise or defer.

## Phase 0 — Foundation and contracts

**Build:** monorepo, project/task domain models, API skeleton, CLI skeleton, database migrations, provider adapter interface, telemetry conventions and architecture decisions.

**Exit criteria:**

- `aitk` can authenticate and select a project.
- API can create/read/cancel a task.
- Task transitions are validated and audited.
- Contracts are versioned and compatibility-tested.
- Local development environment is reproducible.

## Phase 1 — Repository intelligence

**Build:** secure snapshot acquisition, file inventory, TypeScript/JavaScript and Python indexing, Rust baseline indexing, symbol/path search, package graph and source-linked context retrieval.

**Exit criteria:**

- Every index is bound to a repository commit SHA.
- Source references resolve to exact revision and line ranges.
- Incremental indexing agrees with full indexing on test fixtures.
- Context retrieval returns evidence and provenance.
- Secret/generated/vendor exclusions are tested.

## Phase 2 — Single-agent task runtime

**Build:** provider adapters, model router v1, planner, one bounded coding agent, workflow engine, tool broker and task event stream.

**Exit criteria:**

- A task can be planned, executed, cancelled and resumed.
- Every tool invocation has a policy decision.
- Agent output is stored as an artifact, not applied directly to a shared branch.
- Budgets, timeouts and retry limits are enforced.

## Phase 3 — Isolated execution and independent verification

**Build:** isolated workspace worker, Git worktree handling, build/test runner, verification service, evidence manifest and separate publisher service.

**Exit criteria:**

- Agent-generated code runs only inside an isolated workspace.
- Worker leases have heartbeat and fencing.
- Verifier independently recomputes candidate identity.
- Required checks are bound to the exact candidate tree.
- Publisher rejects altered/stale candidate or mismatched approval.
- Publication creates a draft PR only; merging is unsupported.

## Phase 4 — Multi-agent orchestration

**Build:** analyst, planner, implementer, test, security and reviewer roles; dependency-aware parallelism; bounded repair loops; agent evaluation suite.

**Exit criteria:**

- Parallel tasks use independent workspaces or explicit conflict control.
- Agent roles have typed inputs/outputs and capabilities.
- Independent review is traceable and cannot self-approve publication.
- Evaluation shows measurable improvement over the single-agent baseline without degrading safety.

## Phase 5 — Distributed execution and caching

**Build:** Linux worker pool, remote cache, worker capability scheduling, then macOS/Windows workers and optional GPU pool.

**Exit criteria:**

- Worker identities, leases and artifact provenance are verified.
- Cache keys include toolchain and all relevant inputs.
- Cross-tenant cache isolation is tested.
- Cache corruption and stale worker responses are rejected.
- Build time and cache hit improvements are measured on reproducible benchmarks.

## Phase 6 — Developer workbench

**Build:** web console, IDE extension, task visualization, approval UX, architecture explorer, project policies and usage reporting.

**Exit criteria:**

- CLI/API/IDE agree on task state.
- Approval UI displays exact candidate and action being authorized.
- Audit and trace access is tenant-scoped.
- Accessibility, performance and security checks pass.

## Phase 7 — Continuous engineering intelligence

**Build:** scheduled repository scans, architecture drift, dependency/security watch, test quality insights, provenance-aware memory and recommendations.

**Exit criteria:**

- Recommendations reference evidence and can be dismissed or acted on.
- Memories carry source revision and revalidation policy.
- No autonomous side effect occurs without configured authorization.
- Longitudinal productivity measures are reported with methodology.

## Priority rule

If resources are limited, prioritize in this order:

1. Task contracts and repository snapshots.
2. Repository intelligence.
3. Durable single-agent execution.
4. Isolation and verification.
5. Authorized draft PR publisher.
6. Multi-agent parallelism.
7. Distributed caching and cross-platform workers.
8. IDE/web experience and continuous intelligence.

A safe, useful repository-to-verified-draft-PR flow is more valuable than a large collection of partially implemented agents.
