import type { WorkflowDefinition } from '@ai-toolkit/workflow';
import { describe, expect, it, vi } from 'vitest';
import {
  createWorkflowEngineManager,
  type ExecutionResult,
  type StepExecutor,
} from './index';

const workflow: WorkflowDefinition = {
  id: 'wf',
  name: 'test workflow',
  steps: [
    { id: 'c', action: 'c', dependencies: ['a', 'b'] },
    { id: 'b', action: 'b', dependencies: [] },
    { id: 'a', action: 'a', dependencies: [] },
  ],
};

function makeExecutor(
  handler?: (
    stepId: string,
    input: unknown,
  ) => Promise<ExecutionResult> | ExecutionResult,
): StepExecutor {
  return {
    execute: vi.fn(async (stepId, input) =>
      handler
        ? handler(stepId, input)
        : {
            workflowId: 'wf',
            stepId,
            status: 'success' as const,
            output: input,
          },
    ),
  };
}

describe('createWorkflowEngineManager', () => {
  it('executes workflows step by step in dependency order', async () => {
    const executor = makeExecutor();
    const manager = createWorkflowEngineManager({
      workflows: [workflow],
      executor,
    });
    const engine = manager.createEngine('default');
    expect(manager.getEngine('default')).toBe(engine);

    const results: ExecutionResult[] = [];
    for await (const result of engine.execute('wf')) results.push(result);

    expect(results.map(result => result.stepId)).toEqual(['b', 'a', 'c']);
    expect(results.every(result => result.status === 'success')).toBe(true);
    expect(results.find(result => result.stepId === 'c')?.output).toMatchObject(
      {
        workflow: { id: 'wf' },
        step: { id: 'c' },
      },
    );
  });

  it('parallelizes independent steps in the same layer', async () => {
    const events: string[] = [];
    const executor = makeExecutor(async stepId => {
      events.push(`start:${stepId}`);
      await new Promise(resolve =>
        setTimeout(resolve, stepId === 'a' ? 20 : 1),
      );
      events.push(`end:${stepId}`);
      return { workflowId: 'wf', stepId, status: 'success', output: stepId };
    });
    const manager = createWorkflowEngineManager({ workflows: [workflow] });
    manager.setExecutor(executor);
    const engine = manager.createEngine('parallel');

    const results = await engine.parallelExecute('wf');

    expect(results.map(result => result.stepId)).toEqual(['b', 'a', 'c']);
    // b and a finished before c started, and a/b ran concurrently
    expect(events.indexOf('end:b')).toBeLessThan(events.indexOf('start:c'));
    expect(events.indexOf('end:a')).toBeLessThan(events.indexOf('start:c'));
  });

  it('captures executor throws as failed step results', async () => {
    const manager = createWorkflowEngineManager({
      workflows: [workflow],
      executor: makeExecutor(async stepId => {
        if (stepId === 'a') throw new Error('step a exploded');
        return { workflowId: 'wf', stepId, status: 'success', output: stepId };
      }),
    });
    const engine = manager.createEngine('errors');

    const results = await engine.parallelExecute('wf');
    expect(results.find(result => result.stepId === 'a')).toMatchObject({
      status: 'failure',
      output: 'step a exploded',
    });
  });

  it('fails for unknown workflows, cycles, and missing executors', async () => {
    const manager = createWorkflowEngineManager();
    manager.registerWorkflow(workflow);
    const engine = manager.createEngine('e');

    await expect(engine.parallelExecute('missing')).rejects.toThrow(
      /not found/,
    );
    await expect(engine.parallelExecute('wf')).rejects.toThrow(
      /No step executor/,
    );

    manager.registerWorkflow({
      id: 'cycle',
      name: 'cycle',
      steps: [
        { id: 'a', action: 'a', dependencies: ['b'] },
        { id: 'b', action: 'b', dependencies: ['a'] },
      ],
    });
    manager.setExecutor(makeExecutor());
    await expect(engine.parallelExecute('cycle')).rejects.toThrow(
      /cycle|unknown/,
    );

    expect(() => manager.createEngine('')).toThrow(/non-empty/);
    expect(() => manager.registerWorkflow({ ...workflow, id: '' })).toThrow(
      /non-empty/,
    );
  });
});
