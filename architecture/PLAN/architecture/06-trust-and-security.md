# Trust, Security and Policy Blueprint

## 1. Threat model

Treat prompts, repository files, issue content, documentation, tool output, package scripts and generated code as untrusted data. The model can be manipulated by prompt injection and must not be considered a security principal.

Primary threats:

- Prompt injection in source files, READMEs, issues and tool output.
- Malicious or compromised dependencies and build scripts.
- Secret exfiltration through model context, logs, tools or network requests.
- Unauthorized filesystem, Git or API changes.
- Compromised worker or stale worker lease.
- Tool misuse and excessive privilege.
- Cross-tenant data leakage.
- Candidate or verification-manifest tampering.
- Approval replay or approval applied to a different patch.
- Supply-chain attacks on workers, toolchains and published artifacts.

## 2. Security principals

Use distinct principals for:

- Human user.
- Project automation identity.
- Agent run.
- Tool invocation.
- Execution worker.
- Verification service.
- Publisher service.

Authorization is evaluated for the actual principal and action. An agent's model output is never authorization.

## 3. Capability policy

Each capability describes:

- Stable capability ID and version.
- Input schema and output schema.
- Read/write/execute/network/publish risk class.
- Required scopes.
- Side-effect classification.
- Approval requirement.
- Resource/time budget.
- Network and filesystem constraints.
- Idempotency behavior.

Policies evaluate subject, action, resource, project, task, candidate, branch, path, risk, budget and environment. Prefer deny-by-default and fail-closed behavior.

## 4. Approval binding

An approval must bind to:

- Approver identity.
- Project and repository.
- Task and requested action.
- Base commit SHA.
- Candidate tree/hash where applicable.
- Target branch.
- Granted scope and expiry.
- Policy version.
- One-time nonce or replay protection.

Changing the candidate invalidates its publication authorization.

## 5. Credential architecture

- Store provider/GitHub credentials in a dedicated secret manager.
- Keep model-provider credentials separate from GitHub publisher credentials.
- Agents receive no raw long-lived secrets.
- Use short-lived, operation-scoped credentials or brokered requests.
- Redact credentials from prompts, traces, tool output and artifacts.
- Rotate and revoke credentials; audit every secret access.
- Avoid sharing a single broad GitHub token across all workers.

## 6. Network policy

Network access is disabled for execution sandboxes by default. Allow only explicit destinations/protocols through a controlled proxy. Block cloud metadata endpoints, private control-plane networks and internal service addresses unless an explicitly approved integration requires them. Validate redirects and DNS/IP resolution to reduce SSRF risk. Re-evaluate destination after redirects and DNS changes.

## 7. Data protection

- Enforce tenant/project boundaries in database queries and object-storage paths/policies.
- Encrypt transport and storage.
- Apply retention and deletion policies to source snapshots, prompts, traces and artifacts.
- Support project-level provider allowlists and data processing restrictions.
- Make training/retention use opt-in and explicit; do not infer consent from platform use.
- Minimize sensitive repository content sent to model providers.

## 8. Supply-chain controls

- Pin worker images and toolchains by immutable digest.
- Verify worker binaries and updates.
- Produce SBOM/provenance for first-party build artifacts where feasible.
- Separate trusted cache write permissions from untrusted jobs.
- Restrict dependency installation network access.
- Record package lockfiles and toolchain identity in evidence.

## 9. Incident response

Provide rapid controls to revoke a worker, disable a capability, block a provider, pause a project, revoke GitHub installation access and quarantine artifacts. Every such action must produce an audit event.

## 10. Security acceptance criteria

A release is not production-ready unless it has tested tenant isolation, tool authorization, approval replay protection, secret redaction, sandbox egress controls, worker lease fencing, publisher credential isolation and candidate integrity validation.
