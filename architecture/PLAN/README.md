# KhulnaSoft AI Toolkit — Architecture Blueprint Pack

**Status:** Proposed reference architecture  
**Audience:** Product, platform, backend, AI/agent, developer tooling, security and infrastructure engineers  
**Purpose:** Turn the AI Toolkit concept into an implementable, verifiable engineering platform.

> This pack is a design blueprint, not an implementation or a claim that the proposed system has been built. It deliberately separates the first production vertical slice from the longer-term target architecture.

## Product intent

AI Toolkit is an AI-powered engineering platform that understands repositories, plans software work, coordinates specialized agents, executes changes in isolated environments, verifies outcomes independently and publishes authorized engineering artifacts.

It is broader than an AI application SDK. A model call is an implementation detail; the primary unit of work is a **verified engineering task**.

## Start here

1. [Product and architecture principles](01-product-blueprint.md)
2. [Target system architecture](architecture/01-system-architecture.md)
3. [Repository and package blueprint](architecture/02-monorepo-blueprint.md)
4. [Task, agent and workflow runtime](architecture/03-agent-and-workflow-runtime.md)
5. [Repository intelligence](architecture/04-repository-intelligence.md)
6. [Execution and build fabric](architecture/05-execution-and-build-fabric.md)
7. [Trust, security and policy](architecture/06-trust-and-security.md)
8. [Verification and publication](architecture/07-verification-and-publishing.md)
9. [Data model and event contracts](architecture/08-data-and-events.md)
10. [API and CLI blueprint](architecture/09-api-and-cli.md)
11. [Observability and evaluation](architecture/10-observability-and-evaluation.md)
12. [Reference architecture comparison](architecture/11-reference-comparison.md)
13. [Implementation roadmap](12-delivery-roadmap.md)

## Blueprint contents

```text
ai-toolkit-blueprints/
├── README.md
├── 01-product-blueprint.md
├── 12-delivery-roadmap.md
├── architecture/
│   ├── 01-system-architecture.md
│   ├── 02-monorepo-blueprint.md
│   ├── 03-agent-and-workflow-runtime.md
│   ├── 04-repository-intelligence.md
│   ├── 05-execution-and-build-fabric.md
│   ├── 06-trust-and-security.md
│   ├── 07-verification-and-publishing.md
│   ├── 08-data-and-events.md
│   ├── 09-api-and-cli.md
│   └── 10-observability-and-evaluation.md
├── contracts/
│   ├── task-spec.example.json
│   ├── agent-contract.example.ts
│   ├── event-envelope.example.json
│   └── verification-manifest.example.json
├── decisions/
│   └── ADR-0001-to-ADR-0012.md
├── operations/
│   ├── production-readiness-checklist.md
│   └── incident-runbooks.md
└── examples/
    └── repository-to-verified-draft-pr.md
```

## Architectural rules

- A task is the product's primary unit of work.
- The workflow engine owns durable execution state; agents are replaceable workers.
- PostgreSQL owns durable business records. Event delivery uses an outbox/inbox pattern.
- Agent-generated code and repository content are untrusted input.
- Every tool operation is authorized against an explicit principal, capability and scope.
- Code execution occurs in an isolated, disposable workspace.
- Verification is independent of the agent that generated the candidate.
- Publication is a separate capability and requires explicit authorization bound to the exact candidate.
- A verification result is valid only for the exact base revision, candidate tree and test configuration it names.
- Model, storage, workflow and worker providers sit behind replaceable interfaces.
- The first release is a modular control-plane application plus separate workers, not dozens of microservices.

## Terminology

| Term              | Meaning                                                                |
| ----------------- | ---------------------------------------------------------------------- |
| Project           | Tenant-owned engineering workspace and policies                        |
| Repository        | Connected source-control repository                                    |
| Snapshot          | Immutable repository revision used by a task                           |
| Task              | Developer objective with constraints and acceptance criteria           |
| Plan              | Versioned DAG of task steps                                            |
| Agent run         | Bounded execution by a specialized agent role                          |
| Tool invocation   | A policy-checked operation requested by an agent                       |
| Workspace         | Isolated checkout / worktree / sandbox for a task                      |
| Candidate         | Immutable proposed change set tied to a base revision                  |
| Evidence manifest | Machine-readable record of candidate identity and verification results |
| Approval          | Authorization to perform a specific action on a specific candidate     |
| Worker            | Registered execution capacity with declared capabilities               |

## Scope and maturity

The pack describes a target architecture and recommended sequencing. It does not claim quantified productivity gains. The 10–100× ambition must be evaluated using accepted, independently verified engineering outcomes and measured human effort, including supervision and rework.
