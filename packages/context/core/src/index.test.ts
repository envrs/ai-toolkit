import { describe, expect, it } from 'vitest';
import {
  ContextError,
  createContextManager,
  createContextStore,
  type Context,
} from './index';

function context(id: string, content: string, metadata = {}): Context {
  return { id, content, metadata, createdAt: 100, updatedAt: 100 };
}

describe('createContextStore', () => {
  it('stores, filters metadata, and returns defensive copies', () => {
    const store = createContextStore();
    store.set(context('a', 'alpha', { tenant: 'acme', kind: 'doc' }));
    store.set(context('b', 'beta', { tenant: 'other', kind: 'doc' }));

    const fetched = store.get('a');
    fetched!.metadata.tenant = 'mutated';
    expect(store.get('a')?.metadata.tenant).toBe('acme');
    expect(store.list({ metadata: { tenant: 'acme' } }).map(c => c.id)).toEqual(
      ['a'],
    );
    expect(store.list({ metadata: { kind: 'doc' } })).toHaveLength(2);
    expect(store.list()).toHaveLength(2);
    store.delete('a');
    expect(store.get('a')).toBeUndefined();
  });

  it('validates contexts on write', () => {
    const store = createContextStore();
    expect(() => store.set(context('', 'x'))).toThrow(ContextError);
    expect(() =>
      store.set({ ...context('a', 'x'), content: 1 as unknown as string }),
    ).toThrow(ContextError);
  });
});

describe('createContextManager', () => {
  it('creates, retrieves, updates, lists, and deletes contexts', () => {
    const manager = createContextManager();
    const created = manager.create('hello', { source: 'test' });
    expect(created.id).toBe('ctx_1');
    expect(created.content).toBe('hello');
    expect(manager.retrieve(created.id)).toEqual(created);

    manager.update(created.id, 'updated');
    expect(manager.retrieve(created.id)?.content).toBe('updated');
    expect(manager.list()).toHaveLength(1);

    manager.delete(created.id);
    expect(manager.retrieve(created.id)).toBeUndefined();
  });

  it('throws when updating an unknown context and validates content', () => {
    const manager = createContextManager();
    expect(() => manager.update('missing', 'x')).toThrow(ContextError);
    expect(() => manager.create(1 as unknown as string)).toThrow(ContextError);
    const created = manager.create('ok');
    expect(() => manager.update(created.id, 2 as unknown as string)).toThrow(
      ContextError,
    );
  });
});
