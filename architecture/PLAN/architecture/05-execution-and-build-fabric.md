# Execution and Distributed Build Fabric

## 1. Objective

Provide isolated, reproducible execution for code changes, tests, security checks and builds across Linux, macOS, Windows and optional GPU capacity.

Execution workers are untrusted infrastructure participants: they receive a narrowly scoped job envelope, not the full control-plane authority.

## 2. Worker architecture

```mermaid
flowchart TB
  S[Scheduler] --> Q[Worker queue / workflow activity]
  Q --> R[Worker registry and capability match]
  R --> L[Lease + fencing token]
  L --> W[Isolated workspace]
  W --> P[Process supervisor]
  P --> T[Build / test / analysis toolchain]
  T --> A[Artifact upload]
  A --> V[Verification service]
  W --> C[Workspace cleanup]
```

## 3. Worker capability declaration

Each worker advertises:

- OS and architecture.
- Supported language/toolchains.
- CPU, memory, disk and optional GPU resources.
- Available sandbox/isolation mechanism.
- Network policy capabilities.
- Cache namespaces supported.
- Image/toolchain versions.
- Worker agent version.
- Health and maintenance state.

A job requests capabilities, not a hardcoded worker name. Scheduler matching considers constraints, capacity, region, queue wait, project policy and cost.

## 4. Execution protocol

A job includes:

- Job/task/step IDs and idempotency key.
- Repository snapshot or artifact references.
- Requested operation and structured arguments.
- Workspace policy and allowed paths.
- Toolchain image identity.
- Environment allowlist (not arbitrary secret values).
- Resource limits and deadline.
- Network policy.
- Output artifact contract.
- Cancellation token and lease fencing token.

Worker reports progress and heartbeats. Results are accepted only from the current lease holder.

## 5. Isolation requirements

- One disposable workspace per task or isolated step.
- Unprivileged UID and least filesystem mounts.
- No host Docker socket or control-plane filesystem mount.
- CPU, memory, disk, process-count and wall-clock limits.
- Network disabled by default; explicit egress proxy/policy where needed.
- Secrets delivered just-in-time through a broker and scoped to the operation.
- Workspace cleanup on success, failure, cancellation and lease expiry.
- Container isolation is not a complete security boundary for hostile code; use stronger microVM/VM isolation for higher-risk workloads.

## 6. Git workspace strategy

- Pin the base commit SHA.
- Create a per-task clone/worktree or immutable source snapshot.
- Agents modify only their assigned workspace.
- Parallel agents use separate worktrees or branches.
- Integrator rebases/merges selected changes and resolves conflicts.
- Candidate identity is computed after integration.
- Never let two agents concurrently mutate the same working directory without explicit coordination.

## 7. Build cache blueprint

Support layered caches:

1. Dependency download cache.
2. Compiler cache (for example, sccache where compatible).
3. Content-addressed build artifact cache.
4. Container/image cache.
5. Carefully scoped test-result cache.

Cache key should include all semantically relevant inputs:

`hash(source inputs, dependency lockfiles, compiler/toolchain identity, flags, target triple, environment allowlist, build recipe, relevant configuration)`

Rules:

- Cache writes are immutable and content-addressed.
- Artifacts are integrity-checked and may be signed.
- Untrusted jobs cannot overwrite trusted namespaces.
- Cache reads respect project/tenant isolation.
- Do not cache nondeterministic tests or tests with external side effects unless a safe contract exists.
- Cache hits still undergo required artifact integrity and verification checks.

## 8. Cost and scheduling controls

Apply per-project and per-task quotas for compute minutes, memory, concurrency, model spend and storage. Prefer local or low-cost capacity when policy and quality allow. Reserve macOS/Windows/GPU resources for tasks that actually need them.

## 9. Worker lifecycle

States: `registered`, `healthy`, `leased`, `draining`, `unhealthy`, `offline`, `retired`.

Workers must support drain-before-upgrade, heartbeat expiry, lease recovery, idempotent result upload and secure cleanup. A worker cannot extend a lease indefinitely without valid progress/heartbeat.
