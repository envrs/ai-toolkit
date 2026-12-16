import { describe, expect, it } from 'vitest';
import {
  RuntimeContextError,
  createRuntimeContextManager,
  createRuntimeTracker,
} from './index';

describe('createRuntimeContextManager', () => {
  it('creates execution contexts and tracks state', () => {
    const manager = createRuntimeContextManager();
    const id = manager.createContext();
    expect(id).toBe('exec_1');
    expect(manager.getContext(id)).toMatchObject({
      executionId: 'exec_1',
      state: {},
      contextStack: [],
    });

    manager.trackState(id, { step: 1, tenant: 'acme' });
    manager.trackState(id, { step: 2 });
    expect(manager.getContext(id)?.state).toEqual({
      step: 2,
      tenant: 'acme',
    });
    expect(manager.listContexts()).toHaveLength(1);
  });

  it('closes contexts with an endTime and keeps them queryable', () => {
    const manager = createRuntimeContextManager();
    const id = manager.createContext();
    manager.closeContext(id);
    const closed = manager.getContext(id);
    expect(closed?.endTime).toEqual(expect.any(Number));
    expect(() => manager.trackState(id, { after: true })).toThrow(
      RuntimeContextError,
    );
    manager.closeContext(id); // idempotent
    expect(() => manager.closeContext('missing')).toThrow(RuntimeContextError);
    expect(() => manager.trackState('missing', {})).toThrow(
      RuntimeContextError,
    );
  });

  it('returns defensive copies of runtime contexts', () => {
    const manager = createRuntimeContextManager();
    const id = manager.createContext();
    manager.trackState(id, { nested: { count: 1 } });
    const fetched = manager.getContext(id);
    fetched!.contextStack.push('mutated');
    expect(manager.getContext(id)?.contextStack).toEqual([]);
  });
});

describe('createRuntimeTracker', () => {
  it('rejects duplicate ids and invalid state', () => {
    const tracker = createRuntimeTracker();
    tracker.start('run-1');
    expect(() => tracker.start('run-1')).toThrow(RuntimeContextError);
    expect(() => tracker.start('')).toThrow(RuntimeContextError);
    expect(() => tracker.track('run-1', null as never)).toThrow(
      RuntimeContextError,
    );
    expect(tracker.getContext('missing')).toBeUndefined();
    tracker.end('run-1');
    expect(tracker.getContext('run-1')?.endTime).toBeTypeOf('number');
  });
});
