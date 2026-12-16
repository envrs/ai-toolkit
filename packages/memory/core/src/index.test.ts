import { describe, expect, it } from 'vitest';
import { MemoryError, createMemoryManager, createMemoryStore } from './index';

function entry(
  id: string,
  content: string,
  type: 'short-term' | 'long-term' | 'semantic' | 'episodic' = 'short-term',
) {
  return {
    id,
    content,
    type,
    metadata: { source: 'test' },
    createdAt: 100,
    updatedAt: 200,
  };
}

describe('createMemoryStore', () => {
  it('stores, lists by type, and returns defensive copies', () => {
    const store = createMemoryStore();
    store.set(entry('a', 'alpha', 'short-term'));
    store.set(entry('b', 'beta', 'long-term'));

    const fetched = store.get('a');
    expect(fetched).toEqual(entry('a', 'alpha'));
    fetched!.metadata.source = 'mutated';

    expect(store.get('a')?.metadata).toEqual({ source: 'test' });
    expect(store.list()).toHaveLength(2);
    expect(store.list({ type: 'long-term' }).map(item => item.id)).toEqual([
      'b',
    ]);
    store.delete('a');
    expect(store.get('a')).toBeUndefined();
  });

  it('validates entries on write', () => {
    const store = createMemoryStore();
    expect(() => store.set(entry('', 'x'))).toThrow(MemoryError);
    expect(() =>
      store.set({ ...entry('a', 'x'), content: 1 as unknown as string }),
    ).toThrow(MemoryError);
  });
});

describe('createMemoryManager', () => {
  it('stores and retrieves entries', () => {
    const manager = createMemoryManager();
    manager.store(entry('a', 'hello world'));
    expect(manager.retrieve('a')?.content).toBe('hello world');
    expect(manager.list()).toHaveLength(1);
    manager.delete('a');
    expect(manager.retrieve('a')).toBeUndefined();
  });

  it('searches case-insensitively and ranks multi-term matches', () => {
    const manager = createMemoryManager();
    manager.store(entry('a', 'The quick brown fox', 'short-term'));
    manager.store(entry('b', 'quick quick brown fox fox', 'long-term'));
    manager.store(entry('c', 'unrelated content'));

    expect(manager.search('QUICK fox').map(item => item.id)).toEqual([
      'b',
      'a',
    ]);
    expect(manager.search('brown')).toHaveLength(2);
    expect(manager.search('   ')).toEqual([]);
    expect(manager.search('missing')).toEqual([]);
  });

  it('matches metadata terms and generates ids for empty ids', () => {
    const manager = createMemoryManager();
    manager.store({ ...entry('', 'content'), metadata: { topic: 'quantum' } });
    expect(manager.list()).toHaveLength(1);
    expect(manager.list()[0]!.id).toMatch(/^mem_/);
    expect(manager.search('quantum')).toHaveLength(1);
  });
});
