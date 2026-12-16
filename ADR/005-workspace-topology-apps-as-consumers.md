# ADR-005: Workspace Topology — Apps as Non-Published Consumers

**Status:** Superseded  
**Date:** 2026-08-05  
**Stakeholders:** SDK core, docs, marketing, developer experience

---

## Context

The platform-primitives migration considered separating SDK primitives (`packages/*`) from applications. At the time, app workspaces were not consistently integrated and there was a proposal to promote the playground out of `examples/`.

## Decision

- The repository no longer contains an `apps/` workspace. Public-facing app surfaces were removed from this repo.
- `packages/*` must not depend on `examples/*`.
- Examples remain runnable, non-published workspace content and may depend on `@ai-toolkit/*` packages.

## Rationale

Keeps the SDK free of app coupling and avoids maintaining app workspace topology in this repository.

## Consequences

### Positive

- Smaller workspace surface; no app/package dependency direction to enforce.

### Negative / Trade-offs

- Any future app workspace would need a new ADR and validator/workspace updates.

## Implementation

- **Timeline**: N/A (superseded by removal of `apps/`)
- **Owner**: SDK core
- **Effort**: Small
- **Risk**: Low

## References

- Related: ADR-004 (published names unchanged), ADR-008 (dependency direction)
