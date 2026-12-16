import { describe, expect, it } from 'vitest';
import {
  ExecutionNotFoundError,
  createDurableEngine,
  createMemoryDurableStore,
} from './index';

function execution(state: Record<string, unknown> = {}) {
  return {
    executionId: 'exec-1',
    workflowId: 'wf',
    state,
    persisted: false,
    createdAt: 100,
  };
}

describe('createMemoryDurableStore', () => {
  it('persists, restores copies, and deletes executions', async () => {
    const store = createMemoryDurableStore();
    await store.persist(execution({ step: 1 }));

    const restored = await store.restore('exec-1');
    expect(restored).toEqual({
      ...execution({ step: 1 }),
      persisted: true,
    });

    restored!.state.step = 99;
    expect((await store.restore('exec-1'))?.state).toEqual({ step: 1 });

    await store.delete('exec-1');
    await expect(store.restore('exec-1')).resolves.toBeUndefined();
    await expect(
      store.persist({ ...execution(), executionId: '' }),
    ).rejects.toThrow(/non-empty/);
  });
});

describe('createDurableEngine', () => {
  it('checkpoints state and survives a simulated restart', async () => {
    const store = createMemoryDurableStore();
    const engine = createDurableEngine(store);
    await engine.persist(execution({ cursor: 0 }));

    await engine.checkpoint('exec-1', { cursor: 42 });

    // A new engine backed by the same store sees the checkpoint.
    const restarted = createDurableEngine(store);
    const restored = await restarted.restore('exec-1');
    expect(restored).toMatchObject({
      executionId: 'exec-1',
      persisted: true,
      state: { cursor: 42 },
    });
    await expect(restarted.restore('missing')).resolves.toBeUndefined();
  });

  it('rejects checkpoints for unknown executions instead of silently dropping them', async () => {
    const engine = createDurableEngine(createMemoryDurableStore());
    await expect(engine.checkpoint('missing', { x: 1 })).rejects.toBeInstanceOf(
      ExecutionNotFoundError,
    );
  });

  it('deletes persisted executions', async () => {
    const engine = createDurableEngine(createMemoryDurableStore());
    await engine.persist(execution());
    await engine.delete('exec-1');
    await expect(engine.restore('exec-1')).resolves.toBeUndefined();
  });
});
