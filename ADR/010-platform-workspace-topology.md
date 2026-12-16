# ADR-010: Platform Workspace Topology — Apps, Services, and Platform Packages

**Status:** Accepted
**Date:** 2026-12-16
**Stakeholders:** SDK core, platform, infra, developer experience

---

## Context

`architecture/PLAN/` defines the target architecture for KhulnaSoft AI Toolkit
as a task-centric AI engineering platform (control plane, agent runtime,
execution fabric, verification, publisher) alongside the existing published
SDK. The blueprint's monorepo layout requires `apps/`, `services/`, `workers/`,
`integrations/`, and platform packages under `packages/`.

ADR-005 previously removed `apps/` from this repository to keep the SDK free of
app coupling. That decision was marked **Superseded**, and its own text states
that any future app workspace needs a new ADR plus validator/workspace updates.

## Decision

- Reintroduce top-level `apps/`, `services/`, `workers/`, `integrations/`
  (root SCM connectors), and `infra/` directories.
- Add `packages/platform/*` as a new package domain for platform contracts,
  domain model, and ports (`@ai-toolkit/platform-*`). Platform packages are
  `private: true` and `stability: internal` until their APIs stabilize.
- `pnpm-workspace.yaml` gains globs for all of the above;
  `tools/scripts/validate-structure.mjs` treats `platform` as an expected
  domain.
- The published SDK surface (`packages/ai`, `providers`, `integrations`,
  `ui`, `tooling`, `foundation`, `gateway`, `mcp`) is unchanged. Platform code
  consumes it only through platform ports (e.g. model adapters), never via
  deep imports.
- The first deployables are `apps/api` + `services/control-plane` (modular,
  in-memory store for now), `apps/cli` (`aitk`, TypeScript — see
  `architecture/REFACTORING_PLAN.md` D1). `services/verification` and
  `services/publisher` arrive in Phase 3 as separate processes.

## Rationale

The platform blueprint requires durable services, workers, and app surfaces
that cannot live inside the published SDK packages. Keeping everything in one
monorepo preserves shared contracts and tooling; plane boundaries and the
dependency-direction validators prevent platform concerns from leaking into
`ai-toolkit` core.

## Alternatives Considered

- **Split repository for the platform:** rejected for now — shared contracts,
  providers, and tooling argue for one repo; extraction remains possible per
  blueprint §3 "later extraction triggers".
- **Blueprint's flat `packages/<name>` layout:** rejected — `packages/platform/*`
  preserves the domain taxonomy and existing validator model (plan decision D2).
- **Rust CLI now:** deferred — TypeScript `aitk` ships first; Rust rewrite only
  if startup/performance requires it (plan decision D1).

## Consequences

### Positive

- Platform phases 0–3 can land without restructuring again.
- Single source of truth for contracts shared by CLI, API, and services.

### Negative / Trade-offs

- Workspace and CI surface grows; `turbo` builds now cover apps/services.
- Two product identities (SDK + platform) coexist — mitigated by `private` /
  `internal` markers and plane boundaries.

## Implementation

- **Owner**: platform
- **Effort**: Medium
- **Risk**: Medium — mitigated by validators and private packages

## References

- `architecture/PLAN/` (blueprint pack), `architecture/REFACTORING_PLAN.md`
- ADR-005 (superseded), ADR-006 (export conditions), ADR-008 (dependency direction)
