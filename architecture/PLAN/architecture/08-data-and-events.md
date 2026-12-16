# Data Model and Event Architecture

## 1. Source of truth

PostgreSQL owns durable product state. Object storage owns large immutable byte artifacts. The workflow engine owns execution progression and timers, while task state is mirrored into the product database through idempotent workflow updates.

Use transactional outbox/inbox patterns to publish state changes reliably. Do not assume a database transaction and message delivery are atomic.

## 2. Core entities

```mermaid
erDiagram
  ORGANIZATION ||--o{ PROJECT : owns
  PROJECT ||--o{ REPOSITORY : connects
  REPOSITORY ||--o{ SNAPSHOT : indexes
  PROJECT ||--o{ TASK : contains
  TASK ||--o{ TASK_RUN : executes
  TASK_RUN ||--o{ TASK_STEP : includes
  TASK_STEP ||--o{ AGENT_RUN : assigns
  AGENT_RUN ||--o{ TOOL_INVOCATION : requests
  TASK ||--o{ ARTIFACT : produces
  TASK ||--o{ APPROVAL : requests
  TASK ||--o{ VERIFICATION : validates
  VERIFICATION ||--o{ EVIDENCE_ITEM : records
  PROJECT ||--o{ MEMORY : stores
  PROJECT ||--o{ AUDIT_EVENT : records
```

## 3. Table blueprint

| Table                | Important fields                                                 | Notes                          |
| -------------------- | ---------------------------------------------------------------- | ------------------------------ |
| organizations        | id, name, created_at                                             | Tenant root                    |
| memberships          | organization_id, user_id, role                                   | Authorization mapping          |
| projects             | id, organization_id, name, policy_id                             | Project security scope         |
| repositories         | id, project_id, provider, external_id, default_branch            | Connected repo metadata        |
| repository_snapshots | id, repository_id, commit_sha, tree_hash, index_status           | Immutable revision metadata    |
| tasks                | id, project_id, repository_id, base_sha, status, version         | Durable task record            |
| task_plans           | id, task_id, version, graph_json, created_at                     | Versioned DAG plan             |
| task_runs            | id, task_id, workflow_id, status, attempt                        | Execution run identity         |
| task_steps           | id, task_run_id, step_key, status, input_ref, output_ref         | Workflow step mirror           |
| agent_runs           | id, task_step_id, role, model_ref, status, budget_json           | Agent execution trace          |
| tool_invocations     | id, agent_run_id, capability_id, decision_id, status             | Every requested tool operation |
| worker_leases        | id, worker_id, job_id, fencing_token, expires_at                 | Lease/ownership                |
| artifacts            | id, task_id, kind, uri, sha256, metadata_json                    | Immutable artifact refs        |
| approvals            | id, task_id, candidate_tree_sha, action, approver_id, expires_at | Candidate-bound approval       |
| policy_decisions     | id, principal, action, resource, decision, policy_version        | Authorization evidence         |
| verifications        | id, task_id, candidate_tree_sha, status, manifest_uri            | Independent checks             |
| evidence_items       | id, verification_id, check_id, status, artifact_id               | Per-check evidence             |
| memories             | id, project_id, kind, content, provenance_json, expires_at       | Project-scoped knowledge       |
| audit_events         | id, project_id, actor, action, target, payload_json              | Append-only logical audit      |
| outbox_events        | id, aggregate_id, event_type, payload_json, published_at         | Reliable event delivery        |

Use UUID/ULID identifiers, explicit tenant keys and database indexes for lookup patterns. Apply row-level security where appropriate, but do not rely on it instead of application-level authorization tests.

## 4. Event envelope

All domain events should include:

- `event_id` unique and stable across delivery retries.
- `event_type` and `schema_version`.
- `occurred_at`.
- `tenant_id` and `project_id` where applicable.
- `aggregate_type` and `aggregate_id`.
- `correlation_id`, `causation_id` and `trace_id`.
- `actor` / producer identity.
- Typed payload.

Consumers must be idempotent. Unknown additive fields should be tolerated; incompatible changes require versioning and migration.

## 5. Important domain events

`task.submitted`, `task.validated`, `task.planned`, `task.started`, `task.step.started`, `task.step.completed`, `tool.requested`, `tool.authorized`, `tool.denied`, `approval.requested`, `approval.granted`, `approval.rejected`, `worker.leased`, `worker.heartbeat`, `artifact.created`, `verification.started`, `verification.completed`, `candidate.verified`, `publication.authorized`, `draft_pr.created`, `task.failed`, `task.cancelled`.

Never emit secrets or unrestricted source contents in event payloads. Events should carry references to protected artifacts.

## 6. Retention and deletion

Define retention separately for source snapshots, generated patches, logs, model traces, memory and audit records. Support project deletion and legal retention exceptions. Large object deletion should be asynchronous and auditable. A tombstone/event should prevent stale index or cache references from being reintroduced.

## 7. Consistency patterns

- Persist state transitions and outbox events in one transaction.
- Publish outbox events asynchronously.
- Deduplicate inbound events using event ID and consumer identity.
- Use optimistic concurrency for task state updates.
- Use fencing tokens for worker lease ownership.
- Store artifact metadata transactionally before exposing the artifact as ready.
- Reconcile workflow state and product database state periodically.
