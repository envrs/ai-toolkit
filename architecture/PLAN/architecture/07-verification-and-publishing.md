# Independent Verification and Authorized Publishing

## 1. Objective

Convert an agent-generated change into a candidate that can be independently checked and, after separate authorization, published as a draft pull request.

Verification does not imply authorization. Authorization does not imply verification.

## 2. Candidate lifecycle

```mermaid
flowchart TD
  A[Agent workspace] --> B[Candidate patch]
  B --> C[Normalize and inspect diff]
  C --> D[Build immutable candidate tree]
  D --> E[Run deterministic checks]
  E --> F[Independent review and security checks]
  F --> G{All required checks pass?}
  G -->|No| H[Return findings for bounded repair]
  H --> B
  G -->|Yes| I[Create signed evidence manifest]
  I --> J[Wait for publication authorization]
  J --> K[Publisher independently fetches artifacts]
  K --> L[Recompute hashes and candidate tree]
  L --> M{Manifest and approval match?}
  M -->|No| N[Reject and audit]
  M -->|Yes| O[Create draft PR]
```

## 3. Candidate identity

Candidate identity includes:

- Repository identity.
- Base commit SHA.
- Candidate tree SHA.
- Patch hash.
- Changed paths.
- Task and plan IDs.
- Toolchain/build environment identifiers.
- Artifact manifest version.

A candidate must be immutable after it enters verification. Any content change creates a new candidate ID and requires verification again.

## 4. Verification stages

Required checks are project-configurable, but the initial default should include:

1. Patch integrity and allowed-path check.
2. Formatting and lint.
3. Type checking / static analysis where applicable.
4. Unit tests.
5. Relevant integration tests.
6. Build or package validation.
7. Secret and security scanning.
8. Independent code review.
9. Acceptance-criteria evaluation.
10. Artifact and source revision integrity check.

Checks record command, environment, exit status, duration, output artifact, tool version and candidate identity. A skipped check is not a pass.

## 5. Independent review

The reviewer must not simply repeat the implementer's summary. It receives the base/candidate diff, acceptance criteria, relevant source context and verification results. It should identify correctness, regression, security, maintainability and test-coverage risks. Use a separate agent run and ideally a different model/configuration for critical reviews. High-risk findings require human disposition.

## 6. Evidence manifest

The manifest contains:

- Schema version.
- Task ID and repository identity.
- Base SHA and candidate tree SHA.
- Patch/artifact hashes.
- Required checks and results.
- Reviewer finding summary and disposition.
- Toolchain and environment identity.
- Verification timestamp.
- Verifier identity and signature.
- Policy version.

It must be signed by the verification service or an authorized signing identity. Do not trust a manifest supplied solely by the coding agent.

## 7. Publisher boundary

The publisher is a separate service/process with a dedicated least-privilege GitHub App installation. It must:

1. Validate manifest signature and schema.
2. Retrieve the referenced candidate independently.
3. Recompute patch and tree hashes.
4. Confirm base SHA and target branch are unchanged/allowed.
5. Confirm required checks passed and are not expired.
6. Validate approval identity, scope, expiry and candidate binding.
7. Confirm repository and branch permissions.
8. Create a draft PR only.
9. Record the resulting PR reference and audit event.

It must not merge, alter the candidate, bypass branch protection or invent a green verification state.

## 8. Verification invalidation

Verification becomes invalid when:

- Candidate tree changes.
- Base revision changes in a way that changes the candidate's effective merge base.
- Relevant test or build configuration changes.
- Toolchain identity changes where it affects required checks.
- Required evidence expires or is revoked.
- A critical dependency/security advisory changes the risk assessment.

Define explicit validity windows by check type and project policy.

## 9. Repair loop limits

Allow a small bounded number of automated repair cycles. Each repair creates a new candidate and repeats required checks. Stop on repeated failure, scope expansion, high-risk finding, budget exhaustion or conflicting changes. The platform must surface the blocker rather than silently relaxing acceptance criteria.
