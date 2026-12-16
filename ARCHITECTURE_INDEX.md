# Architecture Documentation Index

Guide to the current architecture docs for this repository.

> **Status (current):** `apps/` was removed from this workspace. The canonical package layout is the domain-based structure under `packages/*` (see `AGENTS.md` and `architecture/domain-mapping.md`). Older migration/redesign plans are historical and should not be treated as active implementation instructions.

---

## Canonical (Current) Docs

### Start here

- **[AGENTS.md](AGENTS.md)** — Repository structure, development commands, coding standards, provider architecture.
- **[ARCHITECTURE_QUICK_REFERENCE.md](ARCHITECTURE_QUICK_REFERENCE.md)** — Day-to-day commands and navigation.

### Architecture (current state)

- **[architecture/domain-mapping.md](architecture/domain-mapping.md)** — Canonical package-to-domain mapping (source of truth for package layout).
- **[architecture/DEPENDENCY_RULES.md](architecture/DEPENDENCY_RULES.md)** — Allowed dependency directions/layers.
- **[architecture/FUTURE_DOMAINS.md](architecture/FUTURE_DOMAINS.md)** — Domain inventory and implementation status.
- **[architecture/runtime-support.md](architecture/runtime-support.md)** — Runtime support matrix.
- **[architecture/model-capabilities.md](architecture/model-capabilities.md)** — Model capability matrix/notes.
- **[architecture/provider-abstraction.md](architecture/provider-abstraction.md)** — Provider abstraction notes.
- **[architecture/GATEWAY_POLICY.md](architecture/GATEWAY_POLICY.md)** — Gateway policy.
- **[architecture/PACKAGE_INVENTORY.md](architecture/PACKAGE_INVENTORY.md)** — Package inventory (verify against workspace when in doubt).

### Decisions (ADRs)

- **[ADR/](ADR/)** — Architecture decisions.
  - [ADR-004](ADR/004-runtime-and-capability-contracts.md) — Runtime/capability contracts
  - [ADR-005](ADR/005-workspace-topology-apps-as-consumers.md) — Workspace topology (**superseded**; `apps/` removed)
  - [ADR-006](ADR/006-export-condition-conventions.md) — Export condition conventions
  - [ADR-007](ADR/007-stability-labels-and-ownership.md) — Stability labels and ownership
  - [ADR-008](ADR/008-dependency-direction-and-validator.md) — Dependency direction and validator
  - [ADR-009](ADR/009-example-metadata-schema.md) — Example metadata schema

### Contributor workflow

- **[CONTRIBUTING.md](CONTRIBUTING.md)** — Contribution process.
- **[CONTRIBUTOR_ONBOARDING.md](CONTRIBUTOR_ONBOARDING.md)** — Onboarding guide.
- **[GETTING_STARTED.md](GETTING_STARTED.md)** — Usage/getting started.

---

## Historical / Superseded (Not Active Plans)

These documents may contain outdated paths, removed `apps/` plans, or pre-migration assumptions. Keep for context only:

- **[ENHANCED_REFACTORING_STRUCTURE.md](ENHANCED_REFACTORING_STRUCTURE.md)** — Historical refactoring/platform planning snapshot (contains superseded apps-restructure items).
- **[architecture/ARCHITECTURE_EXECUTIVE_SUMMARY.md](architecture/ARCHITECTURE_EXECUTIVE_SUMMARY.md)** — Historical executive summary (old package taxonomy).
- **[architecture/ARCHITECTURE_REFINEMENT_PLAN.md](architecture/ARCHITECTURE_REFINEMENT_PLAN.md)** — Historical refinement plan (old package taxonomy).
- **[architecture/PROJECT-STRUCTURE.md](architecture/PROJECT-STRUCTURE.md)** — Historical/proposed structure notes (verify against canonical mapping).
- **[build/baseline-2026-08-05T12-56-24-446Z/](build/baseline-2026-08-05T12-56-24-446Z/)** — Baseline snapshot.

When docs conflict, prefer: `AGENTS.md` -> `architecture/domain-mapping.md` -> `architecture/DEPENDENCY_RULES.md` -> ADRs -> code/workspace (`pnpm-workspace.yaml`, package manifests).
