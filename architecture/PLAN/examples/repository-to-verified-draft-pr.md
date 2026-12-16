# Example Workflow — Repository to Verified Draft PR

## Scenario

A developer requests a bounded change: add request correlation IDs to a service.

## Preconditions

- Repository is connected to a project.
- The base commit is pinned.
- Project policy permits source reading, branch/worktree creation, build/test execution and draft PR creation after approval.
- The worker pool has a compatible isolated runner.
- GitHub App permissions are read-only until the publisher operation.

## Workflow

### Step 1 — Submit

CLI creates a Task with objective, acceptance criteria, allowed paths, budget, deadline and publication approval mode.

### Step 2 — Snapshot and context

Indexer resolves the base commit, creates a source snapshot and retrieves HTTP middleware, logging interfaces, tests and project conventions. Every context item carries source revision and line-range provenance.

### Step 3 — Plan

Planner creates a DAG:

1. Inspect middleware and logging architecture.
2. Identify correlation ID policy and compatibility behavior.
3. Implement in an isolated worktree.
4. Add unit and integration tests.
5. Run verification.
6. Independent review.
7. Produce candidate and evidence.

### Step 4 — Implement

Coding agent receives only the assignment, bounded context and approved capabilities. It requests file/patch/tool operations through the broker. It cannot publish or approve itself.

### Step 5 — Candidate assembly

Integrator captures changed paths and patch, creates an immutable candidate tree and stores it by content hash.

### Step 6 — Independent verification

Verifier fetches candidate and base revisions independently, recomputes tree identity, runs formatting, type-check, unit/integration tests and security checks, then writes a signed evidence manifest.

### Step 7 — Review and approval

Independent reviewer checks the diff and evidence. The UI displays findings, exact candidate tree and draft-PR action. Authorized user approves that exact action/candidate.

### Step 8 — Publish

Separate publisher validates signature, hashes, approval, target branch and GitHub permissions. It creates a draft PR and records the PR URL. It has no merge capability.

## Failure cases

- Tests fail: return findings to a bounded repair step; new candidate must be reverified.
- Base branch advances: rebase/integrate into a new candidate and rerun required checks.
- Approval expires: request a new approval.
- Candidate hash differs: reject publication and investigate.
- Worker lease expires: reject late worker output unless a new fenced lease is issued.
- Provider is unavailable: pause or use a policy-approved fallback; never silently violate privacy/quality policy.

## Definition of done

A draft PR exists, its head tree matches the verified candidate, the verification manifest is attached or linked, and all actions are auditable. The PR remains unmerged.
