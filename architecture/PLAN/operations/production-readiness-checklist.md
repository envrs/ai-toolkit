# Production Readiness Checklist

## Identity and tenant isolation

- [ ] Authentication for humans and service identities is implemented.
- [ ] Every project/repository/task/artifact query is tenant-scoped.
- [ ] Authorization is checked server-side for every action.
- [ ] Cross-tenant database and object-store tests pass.
- [ ] Service identities have separate scopes and revocation paths.

## Secrets and data

- [ ] Provider and GitHub credentials are held outside agent context.
- [ ] Secret broker issues short-lived scoped grants.
- [ ] Logs, traces, events and artifacts redact secrets.
- [ ] Data retention and deletion policies are documented and tested.
- [ ] Project provider allowlists and privacy policies are enforced.

## Agent and tool safety

- [ ] Agent roles have typed contracts and budgets.
- [ ] Tool registry validates schema, scope and risk class.
- [ ] Policy engine fails closed.
- [ ] Approval is bound to task, action, candidate and expiry.
- [ ] Retry and cancellation behavior is tested.
- [ ] Prompt injection tests cover repository files, issues and tool output.

## Execution workers

- [ ] Workspaces are isolated and disposable.
- [ ] No host socket or control-plane credentials are mounted into untrusted jobs.
- [ ] CPU, memory, disk, process and timeout limits are enforced.
- [ ] Network egress is denied by default and tested.
- [ ] Worker leases have heartbeats and fencing tokens.
- [ ] Worker images/toolchains are pinned and verified.
- [ ] Cleanup works after crashes and cancellation.

## Verification and publisher

- [ ] Candidate tree identity is immutable and recomputed independently.
- [ ] Required checks are bound to the exact tree SHA.
- [ ] Skipped checks do not count as passed.
- [ ] Verification manifests are signed and schema-validated.
- [ ] Stale evidence is rejected.
- [ ] Publisher independently downloads and hashes the candidate.
- [ ] Approval is exact-candidate and exact-action bound.
- [ ] Publisher can create draft PRs only; no merge permission exists.

## Reliability and operations

- [ ] Database backups and restore tests pass.
- [ ] Workflow reconciliation and stuck-run recovery are implemented.
- [ ] Outbox/inbox consumers are idempotent.
- [ ] Rate limits and cost budgets are enforced.
- [ ] Provider outage and worker outage runbooks exist.
- [ ] Metrics, traces and alerts are tenant-safe.
- [ ] Incident response can revoke workers, tools, providers and publisher credentials.

## Product quality

- [ ] Repository retrieval is evaluated on curated tasks.
- [ ] Agent outputs include source/evidence references.
- [ ] Acceptance criteria are machine-checkable where possible.
- [ ] Human effort and rework are included in productivity measures.
- [ ] No unsupported 10×/100× productivity claim is published.
