import { describe, expect, it } from 'vitest';
import {
  createHeuristicPlanner,
  topoSort,
  validatePlan,
  PlanValidationError,
} from './index';
import type { TaskSpec } from '@ai-toolkit/platform-contracts';

const task: TaskSpec = {
  schemaVersion: '1.0',
  taskId: 'task_1',
  projectId: 'proj_1',
  repository: {
    repositoryId: 'repo_1',
    provider: 'github',
    owner: 'o',
    name: 'r',
    baseSha: 'abc',
  },
  objective: 'fix the bug',
  acceptanceCriteria: [
    { id: 'ac1', description: 'tests pass', verification: 'unit_test' },
  ],
  status: 'planning',
  version: 1,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

describe('agent planner', () => {
  it('produces a valid role-aware DAG with parallel-safe reviewers', () => {
    const planner = createHeuristicPlanner();
    const plan = planner.plan(task);
    expect(plan.steps).toHaveLength(7);
    expect(() => validatePlan(plan)).not.toThrow();
    const order = topoSort(plan).map(s => s.stepId);
    expect(order.indexOf('step_analyst')).toBeLessThan(
      order.indexOf('step_design'),
    );
    expect(order.indexOf('step_implement')).toBeLessThan(
      order.indexOf('step_test'),
    );
    expect(order.indexOf('step_report')).toBe(order.length - 1);
    // Reviewers are read-only and parallel-safe at the same depth.
    const sec = plan.steps.find(s => s.stepId === 'step_security_review')!;
    const ind = plan.steps.find(s => s.stepId === 'step_independent_review')!;
    expect(sec.role).toBe('security-reviewer');
    expect(ind.role).toBe('independent-reviewer');
    expect(sec.parallelSafe).toBe(true);
    expect(ind.parallelSafe).toBe(true);
    expect(sec.dependsOn).toEqual(ind.dependsOn);
    // Implementer is the only write-capable step.
    const implement = plan.steps.find(s => s.kind === 'implement')!;
    expect(implement.role).toBe('implementer');
    expect(implement.allowedCapabilities).toContain('filesystem.write_file');
    expect(sec.allowedCapabilities).not.toContain('filesystem.write_file');
  });

  it('rejects cycles and unknown deps', () => {
    const planner = createHeuristicPlanner();
    const plan = planner.plan(task);
    const cyclic = {
      ...plan,
      steps: plan.steps.map(s => ({ ...s, dependsOn: ['step_report'] })),
    };
    expect(() => validatePlan(cyclic)).toThrow(PlanValidationError);
    const bad = {
      ...plan,
      steps: plan.steps.map((s, i) =>
        i === 0 ? { ...s, dependsOn: ['nope'] } : s,
      ),
    };
    expect(() => validatePlan(bad)).toThrow(PlanValidationError);
  });
});
