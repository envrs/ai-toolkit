import { describe, expect, it } from 'vitest';
import { createInMemoryWorkflowEngine } from './index';
import type { WorkflowDefinitionImpl, WorkflowStep } from './index';

function sleep(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, ms));
}

async function waitFor(
  runId: string,
  engine: ReturnType<typeof createInMemoryWorkflowEngine>,
  status: string,
) {
  for (let i = 0; i < 100; i++) {
    const run = engine.get(runId);
    if (run?.status === status) return run;
    await sleep(10);
  }
  throw new Error(`run ${runId} never reached ${status}`);
}

describe('in-memory workflow engine', () => {
  it('runs steps serially and completes', async () => {
    const engine = createInMemoryWorkflowEngine();
    const order: string[] = [];
    const step = (id: string): WorkflowStep<number, number> => ({
      stepId: id,
      run: async input => {
        order.push(id);
        return input + 1;
      },
    });
    const def: WorkflowDefinitionImpl<number, number> = {
      workflowId: 'test_wf',
      steps: [step('a'), step('b'), step('c')],
    };
    const run = await engine.start(def, 0);
    const done = await waitFor(run.runId, engine, 'completed');
    expect(done.result).toBe(3);
    expect(order).toEqual(['a', 'b', 'c']);
  });

  it('cancels a running workflow', async () => {
    const engine = createInMemoryWorkflowEngine();
    const def: WorkflowDefinitionImpl<null, null> = {
      workflowId: 'slow_wf',
      steps: [
        {
          stepId: 'slow',
          run: () =>
            new Promise(resolve => setTimeout(() => resolve(null), 500)),
        },
      ],
    };
    const run = await engine.start(def, null);
    await engine.cancel(run.runId);
    const done = await waitFor(run.runId, engine, 'cancelled');
    expect(done.status).toBe('cancelled');
  });

  it('resumes a failed run from its cursor', async () => {
    const engine = createInMemoryWorkflowEngine();
    let attempts = 0;
    const def: WorkflowDefinitionImpl<number, number> = {
      workflowId: 'flaky_wf',
      steps: [
        { stepId: 'ok1', run: async i => i + 1 },
        {
          stepId: 'flaky',
          run: async i => {
            attempts++;
            if (attempts === 1) throw new Error('boom');
            return i + 1;
          },
        },
        { stepId: 'ok2', run: async i => i + 1 },
      ],
    };
    const run = await engine.start(def, 0);
    const failed = await waitFor(run.runId, engine, 'failed');
    expect(failed.cursor).toBe(1); // ok1 completed
    await engine.resume(run.runId);
    const done = await waitFor(run.runId, engine, 'completed');
    expect(done.result).toBe(3);
    expect(attempts).toBe(2);
  });
});
