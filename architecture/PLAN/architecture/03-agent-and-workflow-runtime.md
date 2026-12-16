# Agent and Durable Workflow Runtime

## 1. Runtime model

The platform is task-centric. An agent is a bounded executor for one role within a task, not the owner of the task's durable state.

### Responsibilities

- **Task API:** accepts developer intent and creates durable task records.
- **Planner:** creates a versioned plan and DAG.
- **Workflow engine:** owns state, retries, timers, dependencies, cancellation and recovery.
- **Agent runtime:** executes a single typed assignment using an allowed capability set.
- **Tool broker:** authorizes and executes each tool request.
- **Worker manager:** provides isolated execution capacity.
- **Evidence service:** records outputs and provenance.

## 2. Task state machine

```mermaid
stateDiagram-v2
  [*] --> submitted
  submitted --> validating
  validating --> queued: valid
  validating --> rejected: invalid / unauthorized
  queued --> planning
  planning --> running
  running --> waiting_approval: approval needed
  waiting_approval --> running: approved
  waiting_approval --> cancelled: rejected / cancelled
  running --> verifying: candidate ready
  verifying --> needs_changes: checks failed
  needs_changes --> planning: bounded repair cycle
  verifying --> verified: checks passed
  verified --> awaiting_publication_authorization
  awaiting_publication_authorization --> publishing: authorized
  awaiting_publication_authorization --> completed_without_publish: no publication
  publishing --> completed: draft PR created
  running --> failed: terminal error
  planning --> failed: terminal error
  verifying --> failed: unrecoverable error
  queued --> cancelled
  running --> cancelled
  failed --> [*]
  rejected --> [*]
  completed --> [*]
  completed_without_publish --> [*]
  cancelled --> [*]
```

State transitions must be validated in domain code and persisted with an optimistic concurrency version. Never let an agent set task status directly.

## 3. Plan DAG

Each node has:

- Stable step ID and version.
- Typed input and output schema.
- Dependency list.
- Agent role or worker capability.
- Resource and cost budget.
- Timeout and retry policy.
- Required tool capabilities.
- Stop conditions.
- Side-effect classification.
- Evidence expected on completion.

Only independent nodes may execute in parallel. Shared-file editing should use separate worktrees and an explicit integration/rebase step, or be serialized.

## 4. Agent roles

Initial roles:

| Role                      | Output                                          |
| ------------------------- | ----------------------------------------------- |
| Repository analyst        | Evidence-backed repository findings             |
| Architect/planner         | Design, plan DAG and acceptance criteria        |
| Implementer               | Candidate patch and change summary              |
| Test engineer             | Test plan, test changes and execution requests  |
| Security reviewer         | Findings with severity and evidence             |
| Independent code reviewer | Review comments and disposition                 |
| Documentation agent       | Source-linked documentation patch               |
| Orchestrator              | Scheduling decisions and task state transitions |

Use one shared runtime with role configuration. Do not create separate agent frameworks for each role.

## 5. Agent contract

An agent receives a bounded assignment:

```ts
export interface AgentAssignment<TInput> {
  taskId: string;
  stepId: string;
  runId: string;
  role: string;
  input: TInput;
  repositorySnapshot?: {
    repositoryId: string;
    baseSha: string;
    snapshotUri: string;
  };
  allowedCapabilities: string[];
  budget: {
    maxModelCalls: number;
    maxTokens?: number;
    maxCostMicros?: number;
    deadlineAt: string;
  };
  abortSignal: AbortSignal;
}
```

The agent returns a typed outcome: `completed`, `needs_input`, `blocked`, `failed` or `cancelled`, plus artifact references and evidence. It does not return an arbitrary instruction that is automatically executed.

## 6. Model routing

Selection inputs:

- Required model capabilities and modality.
- Task risk and quality level.
- Context length requirement.
- Privacy / data residency constraints.
- Latency target.
- Cost budget.
- Provider health and quota.
- Evaluation results for the task category.

The router should support provider adapters and local models. Use Vercel AI SDK as an adapter/integration option, not as the domain model for the entire platform. Normalize provider responses at the model-adapter boundary.

Fallbacks must preserve the same security, privacy and quality constraints. Never silently route restricted repository content to a provider that is not approved for that project.

## 7. Tool broker

Agents emit typed tool requests. The broker:

1. Resolves the registered capability.
2. Validates the input schema.
3. Resolves the principal and project scope.
4. Evaluates policy and budget.
5. Obtains approval when required.
6. Issues a short-lived execution grant.
7. Runs the adapter in the appropriate boundary.
8. Validates and stores the output.
9. Emits an audit event.

## 8. Durable workflow selection

Use a durable workflow engine behind a platform-owned interface. A Temporal-style engine is a reasonable production candidate for retries, timers, signals, activity heartbeats and workflow replay. Keep its SDK types out of domain contracts.

Do not combine multiple systems as competing owners of task state. If a separate event bus is added, it is for fan-out/streaming/integration, not a second workflow database.

For a small local development mode, provide an in-process or database-backed test implementation of the workflow interface. Do not claim it has production durability equivalent to the durable engine.

## 9. Concurrency, retries and idempotency

- Every step execution has an idempotency key.
- Retry only classified transient failures.
- Use bounded exponential backoff with jitter.
- Tool side effects require idempotency keys or explicit at-most-once handling.
- A worker lease includes expiry, heartbeat and fencing token.
- Late worker results are rejected when their fencing token is stale.
- Cancellation propagates to model calls, tools, child processes and workspace cleanup.
- Limit parallelism by project budget, worker capacity and provider quota.

## 10. Memory policy

Memory has separate read and write operations. Every memory record stores tenant/project scope, type, source revision, source URI, author/agent, confidence, created time, last verified time and expiry/review policy. Agents may propose memories; trusted system logic decides whether to persist them. Never treat retrieved memory as policy or executable instructions.
