# System Architecture Blueprint

## 1. Architecture overview

AI Toolkit is organized into six planes and a shared platform foundation.

```mermaid
flowchart TB
  U[Developer / Automation]
  subgraph UX[Developer Experience]
    CLI[CLI]
    IDE[IDE Extension]
    WEB[Web Console]
    SDK[Public SDK / API]
  end
  subgraph CP[Control and Orchestration]
    API[Task API]
    PLAN[Planner]
    WF[Durable Workflow Engine]
    SCH[Worker Scheduler]
  end
  subgraph AI[Intelligence]
    CTX[Context Engine]
    AG[Agent Runtime]
    ROUTER[Model Router]
    MEM[Engineering Memory]
  end
  subgraph TOOLS[Tools and Integrations]
    REG[Capability Registry]
    MCP[MCP / Connectors]
    SCM[Git / GitHub]
  end
  subgraph EX[Execution Fabric]
    SB[Isolated Workspace]
    WK[Build / Test Workers]
    CACHE[Remote Build Cache]
  end
  subgraph TRUST[Trust and Verification]
    POL[Policy Engine]
    VER[Independent Verification]
    EVID[Evidence Store]
    PUB[Authorized Publisher]
  end
  subgraph DATA[Shared Foundation]
    DB[(PostgreSQL)]
    OBJ[(Object Storage)]
    BUS[Outbox / Event Transport]
    OBS[Telemetry]
  end
  U-->CLI & IDE & WEB & SDK
  CLI & IDE & WEB & SDK-->API
  API-->PLAN-->WF-->SCH
  WF-->AG
  CTX<-->AG
  MEM<-->CTX
  AG-->ROUTER
  AG-->REG
  REG-->POL
  POL-->MCP & SCM
  SCH-->SB-->WK
  WK<-->CACHE
  WK-->VER-->EVID-->PUB
  API---DB
  WF---DB
  DB-->BUS
  EVID---OBJ
  AG---OBS
  WK---OBS
```

## 2. Plane responsibilities

### Developer experience

Owns interaction and presentation. It must not implement business authorization or own task truth. CLI, IDE and web clients call the same versioned API.

### Control and orchestration

Owns tenant/project validation, task creation, planning lifecycle, durable task state, dependency scheduling, cancellation, budgets, retries and worker assignment.

### Intelligence

Owns model selection, agent execution, context assembly, retrieval and project memory. It emits plans and proposed actions; it does not bypass capability authorization.

### Tools and integrations

Provides typed capability adapters for source control, MCP, issue trackers, file operations and developer tools. Every operation declares risk, permissions, side effects and timeout behavior.

### Execution fabric

Owns isolated workspaces, process execution, build/test workers and cache interaction. Workers do not receive control-plane database credentials or broad user credentials.

### Trust and verification

Owns policy decisions, approval requirements, candidate integrity, independent verification, evidence manifests and publication authorization.

### Shared foundation

PostgreSQL is the durable business record. Object storage holds large immutable artifacts. An outbox/inbox mechanism safely connects database commits to asynchronous delivery. Telemetry correlates operations across planes.

## 3. Deployment topology

### First production deployment

Start with:

- One modular control-plane application (API, project/task domain, policy integration and orchestration adapter).
- One durable workflow engine deployment or managed service.
- Separate worker processes/pools.
- PostgreSQL.
- S3-compatible object storage.
- An optional event transport for fan-out and integrations.
- OpenTelemetry-compatible collection and dashboards.

Keep modules independently testable even when deployed together. Separate the publisher from the general worker process from the first release.

### Later extraction triggers

Extract a module into a separate service only when at least one is true:

- It needs a distinct security boundary or credential set.
- It has materially different scaling requirements.
- It has an independent release cadence or availability target.
- It requires a different runtime or operating system.
- Failure isolation cannot be achieved adequately within the current process boundary.

Do not create services solely to mirror directory names.

## 4. Core request lifecycle

1. Client submits a task with project, repository, base revision, objective and acceptance criteria.
2. API validates identity, project access, request limits and repository connection.
3. Repository service resolves and pins a source snapshot.
4. Context engine gathers relevant symbols, files, dependency edges, docs and prior decisions.
5. Planner creates a versioned task DAG and explicit completion criteria.
6. Policy engine evaluates the proposed tools and required capabilities.
7. Workflow engine dispatches bounded work to agents and execution workers.
8. Candidate changes are assembled in an isolated workspace.
9. Independent verification evaluates the exact candidate tree.
10. Evidence is stored and a verification manifest is generated.
11. Publisher checks the manifest, exact candidate, approval and GitHub scope before opening a draft PR.

## 5. System invariants

- Every task references an immutable base repository revision.
- Every execution step has a task, run, trace and idempotency identity.
- Every tool operation has a policy decision.
- Every workspace has an owner, expiry and cleanup policy.
- Every artifact is content-addressed or otherwise integrity-checked.
- A candidate cannot be changed after verification without invalidating that verification.
- Approval binds to an action and exact candidate identity.
- Publisher never merges in the initial product scope.
- Retries cannot duplicate non-idempotent side effects without idempotency protection.

## 6. Reliability boundaries

Use bounded retries with jitter for transient provider and worker errors. Do not retry authorization denials, invalid input or deterministic build failures without a changed input. Use workflow heartbeats and leases for workers. Reconcile orphaned workspaces and artifact uploads. Persist state transitions before publishing events.
