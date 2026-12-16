# Reference Architecture Comparison — Vercel AI SDK and AI Toolkit

## Purpose

Use Vercel AI SDK as a source of proven AI application and provider integration patterns, while defining AI Toolkit around software engineering tasks and verified outcomes.

## Reuse as patterns

| Vercel AI SDK concept     | Pattern to learn from                              | AI Toolkit adaptation                                       |
| ------------------------- | -------------------------------------------------- | ----------------------------------------------------------- |
| Provider specifications   | Stable interfaces decouple core logic from vendors | Platform-owned model capability contracts and adapters      |
| Provider utilities        | Shared HTTP/schema/streaming infrastructure        | Common model and connector adapter utilities                |
| Stream text loop          | Multi-step tool execution and stop conditions      | Durable task-step graph with budget and recovery            |
| Model capability catalogs | Feature metadata drives behavior/docs              | Capability-aware model routing and tool eligibility         |
| MCP integration           | Standardized external tool connections             | Connector option behind central capability broker           |
| Workflow integration      | Durable execution boundary                         | Workflow engine owns task progression                       |
| Harness abstraction       | Common contract around coding runtimes             | Agent adapters operate on platform-provided workspace       |
| Sandbox abstraction       | Explicit filesystem/process/network boundaries     | Disposable per-task execution with policy enforcement       |
| OPA integration           | Policy decisions can gate tool approvals           | Central authorization service for every high-risk operation |
| DevTools / telemetry      | Runs and model steps are inspectable               | Production-safe trace/evidence model with redaction         |

## Do not copy blindly

- Do not make the AI Toolkit core package depend directly on one default gateway implementation. Model routing should be explicit and policy-aware.
- Do not treat model-call traces as a substitute for task-level audit and artifact provenance.
- Do not let an agent's tool loop become the durable workflow engine.
- Do not make a general tool API a substitute for a capability registry and authorization broker.
- Do not treat a sandbox interface as proof of isolation; the worker deployment and host configuration determine the actual security boundary.
- Do not reuse development-only tooling as production observability without reviewing capture, retention and tenant isolation.

## Key architectural distinction

Vercel AI SDK's primary abstraction is an AI model operation and its provider interface. AI Toolkit's primary abstraction is a verified engineering task, which may contain multiple model operations, agent runs, tools, workspace jobs, approvals and verification stages.
