# 01 — Product Blueprint

## 1. Product definition

**KhulnaSoft AI Toolkit** is an AI-powered engineering operating platform. It takes structured developer objectives and turns them into controlled workflows that inspect repositories, create plans, implement bounded changes, run verification and produce auditable artifacts.

### Product promise

> Move from engineering intent to verified engineering outcomes with less repetitive investigation, coordination, execution and validation work.

It must not promise autonomous correctness. The platform makes work faster by combining repository understanding, specialization, safe parallelism, reusable execution infrastructure and independent verification.

## 2. Primary user journeys

1. **Understand:** inspect a repository, map architecture, trace dependencies, explain critical paths and identify risks.
2. **Plan:** turn a request into acceptance criteria, a change plan and a dependency-aware task graph.
3. **Implement:** edit code in an isolated workspace with scoped tools and bounded context.
4. **Validate:** run relevant checks and independently review the exact candidate.
5. **Publish:** produce an evidence-backed draft pull request after explicit authorization.
6. **Maintain:** scan a repository periodically and propose prioritized, evidence-based maintenance tasks.

## 3. Product surfaces

| Surface          | Primary user           | Responsibilities                                              |
| ---------------- | ---------------------- | ------------------------------------------------------------- |
| `aitk` CLI       | Developer / automation | Init, analyze, task, run, verify, review, logs, auth          |
| IDE extension    | Developer              | Context-aware assistance, task launch, diff and approval view |
| Web console      | Team / administrator   | Projects, runs, workers, costs, policies, approvals and audit |
| Public API / SDK | Integrator             | Submit tasks, subscribe to status, retrieve artifacts         |
| GitHub App       | Repository owner       | Read repository context and create authorized draft PRs       |

## 4. Design principles

- **Task-centric, not chat-centric:** conversation is an interface; task state is durable domain data.
- **Evidence before confidence:** claims about code must link to source, test, or execution evidence.
- **Bounded autonomy:** agents operate within explicit scope, budget, tool permissions and stop conditions.
- **Provider portability:** models and execution providers are adapters, not domain dependencies.
- **Human authority:** approval is an explicit first-class domain object, not a prompt convention.
- **Reproducibility:** inputs, snapshots, toolchain identity and outputs are recorded.
- **Progressive complexity:** start with a modular control plane; extract services only for independent scaling or isolation needs.
- **Quality-adjusted throughput:** optimize accepted verified changes, not generated tokens or code volume.

## 5. Initial customer and workload focus

Start with software teams maintaining TypeScript/JavaScript, Python and Rust repositories. These provide a practical mix of application development, package management, test automation and native build workloads. Add C/C++ and cross-platform build support as the execution fabric matures.

Initial tasks should be bounded and reversible:

- Explain a repository module or dependency path.
- Add or update tests for a defined behavior.
- Make a narrow bug fix.
- Update documentation tied to source APIs.
- Diagnose a failing CI job and propose a fix.

Avoid starting with broad “rewrite the entire repository” tasks or unattended production deployments.

## 6. Success model

The primary metric is:

`productivity_multiplier = baseline_human_hours_per_accepted_change / AI_assisted_human_hours_per_accepted_change`

AI-assisted effort includes review, prompt/context preparation, supervision, corrections, failed attempts and final verification. Compare equivalent task categories and quality thresholds.

Supporting metrics:

- Median time to first useful patch.
- Median time to accepted change.
- First-pass verification rate.
- Acceptance rate of generated draft PRs.
- Human intervention minutes per task.
- Rework and regression rate.
- Cost per verified accepted change.
- Context retrieval precision / recall on curated repository questions.
- Worker utilization and cache hit rate.

Do not publish a 10× or 100× claim until supported by repeatable measurements against a documented baseline.

## 7. Out of scope for the first release

- Automatic merging to protected branches.
- Autonomous production deployment.
- Unrestricted shell/network access.
- General-purpose employee surveillance or developer ranking.
- Persistent learning from private repository data without project-level policy and provenance.
- A bespoke model-training platform.
- A large collection of independently deployed microservices.
