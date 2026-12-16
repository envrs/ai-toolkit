# Monorepo and Package Architecture Blueprint

## 1. Repository strategy

Use a monorepo for shared contracts, product surfaces and platform modules. Keep deployable boundaries explicit, but do not force every package to become a service.

Recommended foundation:

- pnpm workspaces + Turborepo for TypeScript packages and applications.
- Cargo workspaces for Rust binaries and libraries.
- A small number of language-neutral contracts expressed through versioned JSON schemas / OpenAPI / protobuf where appropriate.
- Shared CI conventions and repository ownership metadata.

## 2. Proposed repository layout

```text
khulnasoft/ai-toolkit/
├── apps/
│   ├── cli/                      # Rust CLI application
│   ├── console/                  # Next.js web console
│   ├── vscode/                   # VS Code extension
│   └── api/                      # HTTP API host
├── services/
│   ├── control-plane/            # Modular domain application
│   ├── workflow-worker/          # Durable workflow activities
│   ├── repository-indexer/       # Indexing jobs
│   ├── execution-manager/        # Worker and workspace lifecycle
│   ├── verification/             # Independent validation service
│   └── publisher/                # Least-privilege GitHub publisher
├── packages/
│   ├── contracts/                # Versioned API and event schemas
│   ├── domain/                   # Task, project, artifact and policy models
│   ├── model-router/             # Provider-neutral model selection
│   ├── model-adapters/           # AI SDK and local model adapters
│   ├── agent-runtime/             # Common bounded agent runtime
│   ├── agent-planner/             # Plan generation and validation
│   ├── context-engine/            # Context assembly and retrieval
│   ├── repo-index/                # Source/symbol/dependency indexes
│   ├── architecture-graph/        # Graph schema and query layer
│   ├── memory/                    # Provenance-aware project memory
│   ├── workflow/                  # Workflow definitions / interfaces
│   ├── tool-registry/             # Capability contracts and discovery
│   ├── connector-sdk/             # Integration adapter interfaces
│   ├── policy/                    # Authorization and decision contracts
│   ├── sandbox/                   # Workspace and isolation abstractions
│   ├── build-cache/               # Content-addressed cache interface
│   ├── verification/              # Verification contracts and runners
│   ├── evidence/                  # Manifest, signatures and artifact refs
│   ├── telemetry/                 # Trace, event and metric conventions
│   └── evaluation/                # Agent and model evaluation harness
├── workers/
│   ├── common/                    # Worker protocol and registration
│   ├── linux/                     # Linux sandbox/build worker
│   ├── macos/                     # macOS-specific worker
│   ├── windows/                   # Windows worker
│   ├── gpu/                       # GPU workload worker
│   └── language/                  # Node/Python/Rust/C++ worker adapters
├── integrations/
│   ├── github/
│   ├── git/
│   ├── mcp/
│   └── issue-trackers/
├── infra/
│   ├── compose/
│   ├── containers/
│   ├── database/
│   ├── migrations/
│   ├── observability/
│   ├── cache/
│   └── deployment/
├── docs/
│   ├── architecture/
│   ├── adr/
│   ├── api/
│   ├── security/
│   └── operations/
├── examples/
├── tests/
├── scripts/
├── Cargo.toml
├── pnpm-workspace.yaml
├── turbo.json
└── README.md
```

## 3. Initial implementation boundaries

The tree above is the target organization. For the first milestone, start with fewer deployables:

1. `apps/cli` — Rust CLI.
2. `apps/api` + `services/control-plane` — API host and modular TypeScript control plane.
3. `services/workflow-worker` — durable workflow activities.
4. `services/repository-indexer` — can initially run as a workflow activity.
5. `services/verification` — separate process/security boundary.
6. `services/publisher` — separate process and credential boundary.
7. `apps/console` — defer until API/task workflow is usable through CLI.

Many `packages/*` can initially be internal modules in the control-plane workspace. Extract them when they need independent API stability or reuse.

## 4. Dependency direction

Enforce this direction:

```text
apps / services
      |
      v
application modules
      |
      v
domain + contracts
      |
      v
ports / interfaces
      ^
      |
infrastructure adapters
```

Domain packages must not import web frameworks, database clients, provider SDK implementations, GitHub clients or worker-specific process APIs. Infrastructure adapters implement ports declared by application/domain modules.

## 5. Package ownership

| Area           | Owns                                  | Must not own                           |
| -------------- | ------------------------------------- | -------------------------------------- |
| Domain         | IDs, state machines, invariants       | HTTP/database implementation           |
| Model router   | Model capability and selection policy | Task persistence                       |
| Agent runtime  | Agent lifecycle and typed I/O         | Arbitrary infrastructure access        |
| Context engine | Retrieval and context provenance      | User authorization decisions           |
| Workflow       | Durable execution definitions         | Tool-specific credentials              |
| Tool registry  | Capability metadata                   | Secret values                          |
| Sandbox        | Workspace lifecycle boundary          | GitHub publisher credentials           |
| Verification   | Validation results                    | Candidate modification                 |
| Publisher      | Authorized publication                | Code generation or verification claims |

## 6. Build and release rules

- Build dependencies before dependents.
- Validate public package exports and packed artifacts.
- Pin toolchain versions in reproducible build environments.
- Generate SBOM/provenance for published artifacts where supported.
- Keep API and event schemas versioned and compatibility-tested.
- Require tests for package boundary changes.
- Use CODEOWNERS for security, contracts, publisher and worker boundaries.
