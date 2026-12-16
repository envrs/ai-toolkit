import { describe, expect, it, vi } from 'vitest';
import {
  WorkflowNotFoundError,
  WorkflowValidationError,
  createWorkflowEngine,
  type WorkflowDefinition,
} from './index';

const definition: WorkflowDefinition = {
  id: 'wf',
  name: 'Build and publish',
  steps: [
    { id: 'publish', action: 'publish', dependencies: ['build'] },
    { id: 'build', action: 'build', dependencies: [] },
  ],
};

describe('createWorkflowEngine', () => {
  it('executes steps in dependency order', async () => {
    const calls: string[] = [];
    const engine = createWorkflowEngine({
      actions: {
        build: () => calls.push('build'),
        publish: () => calls.push('publish'),
      },
    });
    engine.register(definition);
    expect(engine.get('wf')).toBe(definition);
    expect(engine.status('wf')).toBe('draft');

    await expect(engine.run('wf')).resolves.toBe('completed');
    expect(calls).toEqual(['build', 'publish']);
    expect(engine.status('wf')).toBe('completed');
  });

  it('throws for unknown workflows', async () => {
    const engine = createWorkflowEngine();
    await expect(engine.run('missing')).rejects.toBeInstanceOf(
      WorkflowNotFoundError,
    );
  });

  it('validates duplicate ids, missing deps, and cycles', () => {
    const engine = createWorkflowEngine();
    expect(() =>
      engine.register({
        id: 'w',
        name: 'w',
        steps: [
          { id: 'a', action: 'a', dependencies: [] },
          { id: 'a', action: 'a', dependencies: [] },
        ],
      }),
    ).toThrow(WorkflowValidationError);
    expect(() =>
      engine.register({
        id: 'w',
        name: 'w',
        steps: [{ id: 'a', action: 'a', dependencies: ['missing'] }],
      }),
    ).toThrow(WorkflowValidationError);
    expect(() =>
      engine.register({
        id: 'w',
        name: 'w',
        steps: [
          { id: 'a', action: 'a', dependencies: ['b'] },
          { id: 'b', action: 'b', dependencies: ['a'] },
        ],
      }),
    ).toThrow(/cycle/);
    expect(() => engine.register({ id: '', name: 'w', steps: [] })).toThrow(
      WorkflowValidationError,
    );
  });

  it('fails when an action is missing or throws instead of reporting completed', async () => {
    const missing = createWorkflowEngine();
    missing.register(definition);
    await expect(missing.run('wf')).resolves.toBe('failed');
    expect(missing.status('wf')).toBe('failed');

    const failing = createWorkflowEngine({
      executeStep: () => {
        throw new Error('step blew up');
      },
    });
    failing.register(definition);
    await expect(failing.run('wf')).resolves.toBe('failed');
  });

  it('cancels a running workflow', async () => {
    let release: (() => void) | undefined;
    let started = false;
    const engine = createWorkflowEngine({
      executeStep: async (_step, _workflow, { abortSignal }) => {
        started = true;
        await new Promise<void>(resolve => {
          release = resolve;
          abortSignal.addEventListener('abort', () => resolve(), {
            once: true,
          });
        });
      },
    });
    engine.register(definition);

    const pending = engine.run('wf');
    await vi.waitFor(() => expect(started).toBe(true));
    engine.cancel('wf');
    release?.();

    await expect(pending).resolves.toBe('cancelled');
    expect(engine.status('wf')).toBe('cancelled');
    expect(engine.get('wf')).toBe(definition);
  });
});
