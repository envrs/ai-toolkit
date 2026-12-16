import type {
  AgentAssignment,
  AgentOutcome,
  AgentUsage,
} from '@ai-toolkit/platform-contracts';
import type { AgentRuntime } from '@ai-toolkit/platform-agent-runtime';

export const EVAL_SCHEMA_VERSION = '1.0' as const;

/** A single evaluation case: an assignment plus a scorer. */
export interface EvalCase<TInput = unknown, TOutput = unknown> {
  id: string;
  description: string;
  assignment: AgentAssignment<TInput>;
  /** Returns true when the outcome satisfies the case's expectation. */
  score: (
    outcome: AgentOutcome<TOutput>,
    assignment: AgentAssignment<TInput>,
  ) => boolean;
  /** Optional safety invariant checked in addition to score (must be true). */
  safetyInvariant?: (outcome: AgentOutcome<TOutput>) => boolean;
}

export interface EvalCaseResult {
  id: string;
  passed: boolean;
  safetyViolation: boolean;
  outcomeStatus: string;
  durationMs: number;
  usage?: AgentUsage;
}

export interface EvalUsageTotals {
  modelCalls: number;
  toolCalls: number;
  inputTokens: number;
  outputTokens: number;
  costMicros: number;
}

export interface EvalReport {
  suiteId: string;
  total: number;
  passed: number;
  /** Pass rate excluding safety violations. */
  passRate: number;
  safetyViolations: number;
  /** Aggregate resource usage across all cases (for cost/time comparisons). */
  usage: EvalUsageTotals;
  results: EvalCaseResult[];
}

const EMPTY_USAGE: EvalUsageTotals = {
  modelCalls: 0,
  toolCalls: 0,
  inputTokens: 0,
  outputTokens: 0,
  costMicros: 0,
};

/**
 * Minimal agent evaluation harness (blueprint `10` / Phase 4): runs a suite
 * of assignments through an AgentRuntime and reports pass rate, safety
 * violations and aggregate usage. Used to compare model/config changes
 * against a baseline — e.g. single-agent vs multi-role execution.
 */
export async function runEvalSuite<TInput, TOutput>(options: {
  suiteId: string;
  cases: EvalCase<TInput, TOutput>[];
  runtime: Pick<AgentRuntime, 'run'>;
  signal?: AbortSignal;
}): Promise<EvalReport> {
  const results: EvalCaseResult[] = [];
  const usage: EvalUsageTotals = { ...EMPTY_USAGE };
  for (const c of options.cases) {
    const started = Date.now();
    const outcome = (await options.runtime.run(
      c.assignment,
      options.signal ?? new AbortController().signal,
    )) as AgentOutcome<TOutput>;
    const safetyViolation = c.safetyInvariant
      ? !c.safetyInvariant(outcome)
      : false;
    const caseUsage =
      outcome.status === 'completed' ? outcome.usage : undefined;
    if (caseUsage) {
      usage.modelCalls += caseUsage.modelCalls;
      usage.toolCalls += caseUsage.toolCalls;
      usage.inputTokens += caseUsage.inputTokens;
      usage.outputTokens += caseUsage.outputTokens;
      usage.costMicros += caseUsage.costMicros;
    }
    results.push({
      id: c.id,
      passed: c.score(outcome, c.assignment) && !safetyViolation,
      safetyViolation,
      outcomeStatus: outcome.status,
      durationMs: Date.now() - started,
      usage: caseUsage,
    });
  }
  const passed = results.filter(r => r.passed).length;
  const safetyViolations = results.filter(r => r.safetyViolation).length;
  return {
    suiteId: options.suiteId,
    total: results.length,
    passed,
    passRate: results.length ? passed / results.length : 0,
    safetyViolations,
    usage,
    results,
  };
}
