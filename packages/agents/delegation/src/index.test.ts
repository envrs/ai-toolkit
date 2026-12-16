import { describe, expect, it, vi } from 'vitest';
import {
  DelegationError,
  TaskNotFoundError,
  createDelegationEngine,
  createDelegationManager,
} from './index';

describe('createDelegationManager', () => {
  it('queues tasks as pending for known agents', async () => {
    const manager = createDelegationManager({
      agents: ['researcher', 'writer'],
      defaultAgent: 'researcher',
    });

    const result = await manager.delegate({
      task: 'Find sources',
      priority: 1,
    });

    expect(result).toMatchObject({
      taskId: 'task_1',
      assignedTo: 'researcher',
      status: 'pending',
    });
    expect(manager.getTask('task_1')).toEqual(result);
  });

  it('rejects unknown preferred agents without fabricating acceptance', async () => {
    const manager = createDelegationManager({ agents: ['researcher'] });

    const result = await manager.delegate({
      task: 'x',
      preferredAgent: 'ghost',
      priority: 1,
    });

    expect(result.status).toBe('rejected');
    expect(result.reason).toMatch(/not available/);
  });

  it('rejects when no agents exist', async () => {
    const manager = createDelegationManager();
    const result = await manager.delegate({ task: 'x', priority: 1 });
    expect(result.status).toBe('rejected');
    expect(result.reason).toMatch(/No agent available/);
  });

  it('executes the handler on approve and records its result', async () => {
    const handler = vi.fn(async (task: string) => `done: ${task}`);
    const manager = createDelegationManager({
      handlers: { researcher: handler },
    });

    const pending = await manager.delegate({
      task: 'Research AI',
      preferredAgent: 'researcher',
      priority: 1,
    });
    await manager.approve(pending.taskId);

    expect(handler).toHaveBeenCalledWith(
      'Research AI',
      expect.objectContaining({ task: 'Research AI' }),
    );
    expect(manager.getTask(pending.taskId)).toMatchObject({
      status: 'accepted',
      result: 'done: Research AI',
    });
    // approving twice is idempotent
    await expect(manager.approve(pending.taskId)).resolves.toBeUndefined();
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('keeps a task pending when the handler fails', async () => {
    const manager = createDelegationManager({
      handlers: {
        worker: async () => {
          throw new Error('worker crashed');
        },
      },
    });
    const pending = await manager.delegate({
      task: 'x',
      preferredAgent: 'worker',
      priority: 1,
    });

    await expect(manager.approve(pending.taskId)).rejects.toThrow(
      'worker crashed',
    );
    expect(manager.getTask(pending.taskId)?.status).toBe('pending');
  });

  it('rejects pending tasks and forbids status changes after decision', async () => {
    const manager = createDelegationManager({ agents: ['worker'] });
    const first = await manager.delegate({ task: 'a', priority: 1 });
    await manager.reject(first.taskId, 'not now');
    expect(manager.getTask(first.taskId)).toMatchObject({
      status: 'rejected',
      reason: 'not now',
    });
    await expect(manager.approve(first.taskId)).rejects.toThrow(
      DelegationError,
    );
    await manager.reject(first.taskId, 'ignored');

    const second = await manager.delegate({ task: 'b', priority: 2 });
    await manager.approve(second.taskId);
    await expect(manager.reject(second.taskId, 'late')).rejects.toThrow(
      DelegationError,
    );
  });

  it('validates requests and missing tasks', async () => {
    const manager = createDelegationManager({ agents: ['worker'] });
    await expect(manager.delegate({ task: '  ', priority: 1 })).rejects.toThrow(
      DelegationError,
    );
    await expect(
      manager.delegate({ task: 'x', priority: Number.NaN }),
    ).rejects.toThrow(DelegationError);
    await expect(manager.approve('missing')).rejects.toBeInstanceOf(
      TaskNotFoundError,
    );
    await expect(manager.reject('missing', 'x')).rejects.toBeInstanceOf(
      TaskNotFoundError,
    );
  });

  it('lists tasks ordered by priority', async () => {
    const manager = createDelegationManager({ agents: ['worker'] });
    await manager.delegate({ task: 'low', priority: 10 });
    await manager.delegate({ task: 'high', priority: 1 });
    expect(manager.listTasks().map(task => task.taskId)).toEqual([
      'task_2',
      'task_1',
    ]);
  });
});

describe('createDelegationEngine', () => {
  it('routes to preferred delegator, default, or first registered', async () => {
    const a = createDelegationManager({ agents: ['a'] });
    const b = createDelegationManager({ agents: ['b'] });
    const engine = createDelegationEngine();
    engine.registerDelegator('a', a);
    engine.registerDelegator('b', b);

    expect(engine.getDelegator('a')).toBe(a);
    const preferred = await engine.delegate({
      task: 'x',
      preferredAgent: 'b',
      priority: 1,
    });
    expect(preferred.assignedTo).toBe('b');

    const fallback = await engine.delegate({ task: 'y', priority: 1 });
    expect(fallback.assignedTo).toBe('a');
  });

  it('uses an explicitly provided default manager and errors when empty', async () => {
    const manager = createDelegationManager({ agents: ['worker'] });
    const engine = createDelegationEngine(manager);
    expect((await engine.delegate({ task: 'x', priority: 1 })).assignedTo).toBe(
      'worker',
    );
    await expect(
      createDelegationEngine().delegate({ task: 'x', priority: 1 }),
    ).rejects.toThrow(DelegationError);
  });
});
