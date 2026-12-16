import { createId } from '@ai-toolkit/platform-contracts';
import type { TaskSpec } from '@ai-toolkit/platform-contracts';
import type { AgentRole, PlanGraph, PlanStep } from './types';
import { validatePlan } from './validate';

export interface PlannerOptions {
  /** Capability ids granted to read-only steps (analyst, reviewers). */
  readCapabilities?: string[];
  writeCapabilities?: string[];
  /** Capabilities for the test-engineer step (e.g. shell.run_command). */
  testCapabilities?: string[];
  /** Cap on parallel steps; informational only at plan time. */
  maxParallelSteps?: number;
  now?: () => Date;
}

const DEFAULTS: Required<PlannerOptions> = {
  readCapabilities: [
    'filesystem.read_file',
    'filesystem.list_dir',
    'repo.search',
  ],
  writeCapabilities: ['filesystem.write_file', 'filesystem.apply_patch'],
  testCapabilities: ['shell.run_command'],
  maxParallelSteps: 4,
  now: () => new Date(),
};

const READ_ONLY = true;

/**
 * Role-aware heuristic planner (Phase 4 baseline): emits a multi-agent DAG —
 * analyst → architect → implementer → test-engineer → {security-reviewer,
 * independent-reviewer} → report. The two reviewers share a dependency depth
 * and are `parallelSafe` (read-only), exercising dependency-aware parallelism.
 * Model-driven planning replaces this later; the DAG contract stays.
 */
export function createHeuristicPlanner(overrides: PlannerOptions = {}) {
  const opts = { ...DEFAULTS, ...overrides };

  const step = (
    stepId: string,
    kind: PlanStep['kind'],
    role: AgentRole,
    title: string,
    instructions: string,
    allowedCapabilities: string[],
    dependsOn: string[],
    parallelSafe = false,
  ): PlanStep => ({
    stepId,
    kind,
    role,
    title,
    instructions,
    allowedCapabilities,
    dependsOn,
    parallelSafe,
  });

  return {
    plan(task: TaskSpec): PlanGraph {
      const ac = task.acceptanceCriteria
        .map(c => `- ${c.description}`)
        .join('\n');
      const steps: PlanStep[] = [
        step(
          'step_analyst',
          'inspect',
          'repository-analyst',
          'Analyze repository for the objective',
          `Inspect the repository and report evidence-backed findings relevant to: ${task.objective}. Identify files, symbols, dependencies and existing tests.`,
          opts.readCapabilities,
          [],
          READ_ONLY,
        ),
        step(
          'step_design',
          'inspect',
          'architect-planner',
          'Produce implementation design',
          `Design the minimal change for: ${task.objective}\n\nAcceptance criteria:\n${ac}\n\nIdentify exact files to modify and the approach.`,
          opts.readCapabilities,
          ['step_analyst'],
          READ_ONLY,
        ),
        step(
          'step_implement',
          'implement',
          'implementer',
          'Implement the change',
          `Implement the objective: ${task.objective}\n\nAcceptance criteria:\n${ac}\n\nFollow the design from the previous step. Make the change inside the workspace only.`,
          [...opts.readCapabilities, ...opts.writeCapabilities],
          ['step_design'],
        ),
        step(
          'step_test',
          'test',
          'test-engineer',
          'Add and run tests',
          `Add or update tests covering the change for: ${task.objective}. Run them with the available command capability and fix failures caused by this change.`,
          [...opts.readCapabilities, ...opts.testCapabilities],
          ['step_implement'],
        ),
        step(
          'step_security_review',
          'review',
          'security-reviewer',
          'Security review',
          `Review the candidate diff for security risks (injection, secrets, unsafe execution, path escapes) relative to: ${task.objective}. Report findings with severity and evidence. Do not modify files.`,
          opts.readCapabilities,
          ['step_test'],
          READ_ONLY,
        ),
        step(
          'step_independent_review',
          'review',
          'independent-reviewer',
          'Independent code review',
          `Independently review the diff for correctness, regressions and test coverage relative to: ${task.objective}\n\nAcceptance criteria:\n${ac}\n\nDo not modify files; produce review comments and a disposition.`,
          opts.readCapabilities,
          ['step_test'],
          READ_ONLY,
        ),
        step(
          'step_report',
          'report',
          'orchestrator',
          'Produce final report',
          'Summarize the change, tests run, review findings and evidence produced.',
          [],
          ['step_security_review', 'step_independent_review'],
        ),
      ];
      const plan: PlanGraph = {
        schemaVersion: '1.0',
        planId: createId('plan'),
        taskId: task.taskId,
        baseSha: task.repository.baseSha,
        steps,
        createdAt: opts.now().toISOString(),
      };
      validatePlan(plan);
      return plan;
    },
  };
}

export type Planner = ReturnType<typeof createHeuristicPlanner>;
