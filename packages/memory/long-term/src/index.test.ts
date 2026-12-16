import { describe, expect, it } from 'vitest';
import {
  LongTermMemoryError,
  createInMemoryStorageAdapter,
  createLongTermMemory,
} from './index';

function memory(id: string, content: string, createdAt = Date.now()) {
  return {
    id,
    content,
    metadata: {},
    createdAt,
    updatedAt: createdAt,
    accessCount: 0,
  };
}

describe('createLongTermMemory', () => {
  it('persists through the storage adapter and lists entries', async () => {
    const storage = createInMemoryStorageAdapter();
    const memoryStore = createLongTermMemory(storage);
    await memoryStore.store(memory('a', 'first'));
    await memoryStore.store(memory('b', 'second'));

    const fetched = await memoryStore.retrieve('a');
    expect(fetched).toMatchObject({
      id: 'a',
      content: 'first',
      accessCount: 1,
    });
    expect((await storage.load('a'))?.accessCount).toBe(1);
    expect((await memoryStore.list()).map(entry => entry.id)).toEqual([
      'a',
      'b',
    ]);

    await memoryStore.forget('a');
    await expect(memoryStore.retrieve('a')).resolves.toBeUndefined();
  });

  it('keeps stored and returned values isolated from mutation', async () => {
    const memoryStore = createLongTermMemory();
    const original = memory('a', 'first');
    await memoryStore.store(original);
    const loaded = await memoryStore.retrieve('a');
    loaded!.metadata.changed = true;

    expect((await memoryStore.retrieve('a'))?.metadata).toEqual({});
  });

  it('expires memories via ttl and metadata.expiresAt', async () => {
    const now = Date.now();
    const memoryStore = createLongTermMemory(undefined, { ttlMs: 1000 });
    await memoryStore.store(memory('old', 'old', now - 2000));
    await memoryStore.store(memory('new', 'new', now));

    await expect(memoryStore.retrieve('old')).resolves.toBeUndefined();
    await expect(memoryStore.retrieve('new')).resolves.toBeDefined();
    expect((await memoryStore.list()).map(entry => entry.id)).toEqual(['new']);

    const manual = createLongTermMemory();
    await manual.store({
      ...memory('manual', 'x', now),
      metadata: { expiresAt: now - 1 },
    });
    await expect(manual.retrieve('manual')).resolves.toBeUndefined();
  });

  it('validates entries and ttl options', async () => {
    const memoryStore = createLongTermMemory();
    await expect(memoryStore.store(memory('', 'x'))).rejects.toBeInstanceOf(
      LongTermMemoryError,
    );
    await expect(
      memoryStore.store({ ...memory('a', 'x'), accessCount: -1 }),
    ).rejects.toThrow(LongTermMemoryError);
    expect(() => createLongTermMemory(undefined, { ttlMs: 0 })).toThrow(
      LongTermMemoryError,
    );
  });
});
