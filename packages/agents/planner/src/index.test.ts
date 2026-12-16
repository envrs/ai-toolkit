import { describe, expect, it, vi } from 'vitest';
import {
  InvalidPlanError,
  PlannerNotFoundError,
  createPlanner,
  createPlanningEngine,
} from './index';

describe('createPlanner', () => {
  it('decomposes an objective into sequential steps', async () => {
    const planner = createPlanner();
    const plan = await planner.createPlan(
      'Research topic; Draft outline; Review',
    );

    expect(plan.objective).toBe('Research topic; Draft outline; Review');
    expect(plan.steps.map(step => step.description)).toEqual([
      'Research topic',
      'Draft outline',
      'Review',
    ]);
    expect(plan.steps[0]!.dependencies).toEqual([]);
    expect(plan.steps[1]!.dependencies).toEqual(['step_1']);
    expect(plan.steps[2]!.dependencies).toEqual(['step_2']);
  });

  it('rejects empty objectives', async () => {
    const planner = createPlanner();
    await expect(planner.createPlan('   ')).rejects.toBeInstanceOf(
      InvalidPlanError,
    );
  });

  it('supports a custom decomposition', async () => {
    const planner = createPlanner({
      decompose: () => [
        { description: 'step a', dependencies: [] },
        { description: 'step b', dependencies: [] },
      ],
    });
    const plan = await planner.createPlan('custom');
    expect(plan.steps).toHaveLength(2);
    expect(plan.steps[1]!.dependencies).toEqual([]);
  });

  it('updates a plan and validates the dependency graph', async () => {
    const planner = createPlanner();
    const plan = await planner.createPlan('one; two');

    const updated = await planner.updatePlan(plan.id, [
      { id: 'a', description: 'A', dependencies: [], completed: false },
      { id: 'b', description: 'B', dependencies: ['a'], completed: false },
    ]);
    expect(updated.steps.map(step => step.id)).toEqual(['a', 'b']);

    await expect(
      planner.updatePlan(plan.id, [
        {
          id: 'a',
          description: 'A',
          dependencies: ['missing'],
          completed: false,
        },
      ]),
    ).rejects.toThrow(InvalidPlanError);

    await expect(
      planner.updatePlan(plan.id, [
        { id: 'a', description: 'A', dependencies: ['b'], completed: false },
        { id: 'b', description: 'B', dependencies: ['a'], completed: false },
      ]),
    ).rejects.toThrow(/cycle/);

    await expect(planner.updatePlan('missing', [])).rejects.toThrow(
      InvalidPlanError,
    );
  });

  it('executes steps in dependency order and reports completion', async () => {
    const seen: string[] = [];
    const planner = createPlanner({
      decompose: () => [],
      executeStep: async step => {
        seen.push(step.id);
      },
    });
    const plan = await planner.updatePlan(
      (await planner.createPlan('graph')).id,
      [
        { id: 'c', description: 'C', dependencies: ['b'], completed: false },
        { id: 'a', description: 'A', dependencies: [], completed: false },
        { id: 'b', description: 'B', dependencies: ['a'], completed: false },
      ],
    );

    const executed = [];
    for await (const step of planner.executePlan(plan)) {
      expect(step.completed).toBe(true);
      executed.push(step.id);
    }

    expect(seen).toEqual(['a', 'b', 'c']);
    expect(executed).toEqual(['a', 'b', 'c']);
  });

  it('skips already-completed steps on resume', async () => {
    const executeStep = vi.fn();
    const planner = createPlanner({ decompose: () => [], executeStep });
    const plan = await planner.updatePlan(
      (await planner.createPlan('resume')).id,
      [
        { id: 'a', description: 'A', dependencies: [], completed: true },
        { id: 'b', description: 'B', dependencies: ['a'], completed: false },
      ],
    );
    const executed = [];
    for await (const step of planner.executePlan(plan)) executed.push(step.id);

    expect(executed).toEqual(['b']);
    expect(executeStep).toHaveBeenCalledTimes(1);
  });

  it('propagates step failures instead of marking them completed', async () => {
    const planner = createPlanner({
      decompose: () => [{ description: 'fail' }],
      executeStep: async () => {
        throw new Error('step failed');
      },
    });
    const plan = await planner.createPlan('boom');
    const run = async () => {
      for await (const _step of planner.executePlan(plan)) {
        // drain
      }
    };
    await expect(run()).rejects.toThrow('step failed');
  });
});

describe('createPlanningEngine', () => {
  it('uses the registered planner and errors when none exist', async () => {
    const empty = createPlanningEngine();
    await expect(empty.createPlan('x')).rejects.toBeInstanceOf(
      PlannerNotFoundError,
    );

    const planner = createPlanner();
    const engine = createPlanningEngine();
    engine.registerPlanner('default', planner);
    expect(engine.getPlanner('default')).toBe(planner);
    const plan = await engine.createPlan('task');
    expect(plan.steps).toHaveLength(1);
  });
});
