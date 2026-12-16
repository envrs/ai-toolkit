# Initial Incident Runbooks

## 1. Suspected worker compromise

1. Mark the worker `quarantined`; stop new scheduling.
2. Revoke its worker identity and lease tokens.
3. Fence all outstanding leases and reject late results.
4. Preserve required forensic metadata and isolate its artifacts.
5. Rotate any credentials that could have been exposed.
6. Review network, process, artifact and tool-invocation audit events.
7. Rebuild the worker from a verified image before rejoining the pool.

## 2. Candidate or evidence hash mismatch

1. Stop publication immediately.
2. Mark the candidate and verification manifest invalid.
3. Preserve original artifacts; do not overwrite them.
4. Recompute hashes in a clean verifier environment.
5. Check object-store permissions, artifact pipeline and signing-key access.
6. Re-run verification from the pinned base revision if integrity can be re-established.
7. Require a new candidate and approval if any bytes changed.

## 3. Secret exposure in model/tool traces

1. Disable the affected trace/export path.
2. Restrict access to affected traces and artifacts.
3. Identify and revoke/rotate the exposed secret.
4. Determine tenant, project, provider and time range affected.
5. Inspect access logs for evidence of retrieval or exfiltration.
6. Apply redaction and regression tests before restoring capture.
7. Follow applicable customer notification and incident procedures.

## 4. Workflow backlog or stuck tasks

1. Inspect queue age, active workflow count, worker capacity and provider health.
2. Determine whether the bottleneck is scheduling, provider rate limits, worker leases or artifact transfer.
3. Scale only the constrained pool within budget and quota limits.
4. Reconcile expired leases and orphaned workspaces.
5. Avoid mass retrying non-idempotent tool operations.
6. Communicate expected state and recovery actions to affected users.

## 5. Model provider outage

1. Confirm provider health and quota state.
2. Pause tasks requiring unavailable capabilities.
3. Use fallback routing only if project privacy, capability and quality policies permit it.
4. Preserve task context and idempotency identity.
5. Do not silently downgrade quality thresholds.
6. Resume blocked tasks with an auditable routing decision.
