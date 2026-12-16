# Observability, Evaluation and Productivity Measurement

## 1. Observability goals

A developer or operator should be able to answer:

- What was the task asked to do?
- Which repository revision and context were used?
- Which plan version ran?
- Which agents, models, tools and workers participated?
- Which policy decisions were made?
- What changed and why?
- Which checks ran against which candidate?
- Who authorized publication?
- What did the operation cost and how long did it take?

## 2. Trace hierarchy

```text
Task trace
  ├── API validation span
  ├── repository snapshot / context retrieval spans
  ├── planning span
  ├── workflow span
  │    ├── agent run span
  │    │    ├── model call spans
  │    │    └── tool invocation spans
  │    └── worker job spans
  ├── candidate assembly span
  ├── verification spans
  └── publication span
```

Use OpenTelemetry-compatible trace context across HTTP, workflow activities, workers and tool adapters. Persist stable task/run/step identifiers as trace attributes.

## 3. Security-aware telemetry

- Redact secrets before export and before persistence.
- Default to metadata and protected artifact references, not full prompt/source payload capture.
- Make raw model input/output capture opt-in per project with retention limits.
- Enforce tenant-scoped trace access.
- Sanitize tool output and untrusted strings in the UI.
- Avoid embedding source code, secrets or personal data in metric labels.

## 4. Metrics

### Product outcomes

- Tasks submitted/completed/failed/cancelled.
- Accepted draft PRs / verified candidates.
- Time to first useful patch.
- Time to verified candidate.
- Human review and supervision minutes.
- Rework and regression rate.
- Cost per accepted verified change.

### Runtime operations

- Workflow queue wait and activity duration.
- Worker availability, lease expiry and job retries.
- Model latency, timeout, rate-limit and fallback frequency.
- Tool invocation count and denial rate.
- Verification duration and pass/fail distribution.
- Artifact upload/download failures.
- Cache hit/miss and invalidation rate.

### Repository intelligence

- Index duration and freshness.
- Symbol extraction coverage.
- Graph edge precision on validation fixtures.
- Retrieval relevance and source citation accuracy.
- Incremental/full indexing consistency.

## 5. Evaluation framework

Maintain versioned evaluation datasets for:

- Repository question answering with source-grounded expected evidence.
- Change-impact analysis.
- Planning quality and DAG validity.
- Code patch correctness.
- Test generation effectiveness.
- Security detection precision/recall.
- Review finding usefulness.
- Tool selection and authorization compliance.
- Prompt injection resistance.

Every model/agent/prompt/tool change should run relevant offline evaluations before rollout. Use canary traffic and rollback for regressions.

## 6. Agent scorecards

Do not score agents on token volume or self-reported confidence. Score on completion rate, correctness, evidence quality, policy compliance, rework, time, cost and human acceptance. Compare agents only across equivalent task sets and constraints.

## 7. Model router feedback

Router optimization uses measured task outcomes by category, not generic model popularity. Keep privacy constraints and project allowlists as hard routing constraints. A cheap model is selected only when it meets task-specific quality thresholds.

## 8. SLO starting points

Set initial SLOs only after collecting baseline traffic. Define availability for control-plane APIs separately from completion latency for asynchronous tasks. Task completion depends on repository size, worker queue, provider service and test suite; use service-specific targets instead of one misleading global SLA.
