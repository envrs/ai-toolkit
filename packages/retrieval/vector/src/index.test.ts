import { describe, expect, it } from 'vitest';
import {
  VectorStoreError,
  cosineSimilarity,
  createInMemoryVectorStore,
  createVectorDatabase,
} from './index';

describe('cosineSimilarity', () => {
  it('computes similarity', () => {
    expect(cosineSimilarity([1, 0], [1, 0])).toBe(1);
    expect(cosineSimilarity([1, 0], [0, 1])).toBe(0);
    expect(() => cosineSimilarity([], [])).toThrow(VectorStoreError);
  });
});

describe('createInMemoryVectorStore', () => {
  it('inserts and searches by similarity', async () => {
    const store = createInMemoryVectorStore();
    await store.insert({ id: 'a', vector: [1, 0], metadata: { label: 'a' } });
    await store.insert({
      id: 'b',
      vector: [0.9, 0.1],
      metadata: { label: 'b' },
    });
    await store.insert({ id: 'c', vector: [0, 1], metadata: { label: 'c' } });

    const results = await store.search([1, 0], 2);
    expect(results.map(r => r.id)).toEqual(['a', 'b']);

    await store.delete('a');
    expect((await store.search([1, 0], 2)).map(r => r.id)).toEqual(['b', 'c']);
  });

  it('validates records and queries', async () => {
    const store = createInMemoryVectorStore();
    await expect(
      store.insert({ id: '', vector: [1], metadata: {} }),
    ).rejects.toThrow(VectorStoreError);
    await store.insert({ id: 'a', vector: [1, 0], metadata: {} });
    await expect(
      store.insert({ id: 'b', vector: [1], metadata: {} }),
    ).rejects.toThrow(/dimension mismatch/);
    await expect(store.search([], 1)).rejects.toThrow(VectorStoreError);
    await expect(store.search([1, 0], 0)).rejects.toThrow(VectorStoreError);
  });
});

describe('createVectorDatabase', () => {
  it('requires connection and manages collections', async () => {
    const db = createVectorDatabase();
    expect(() => db.getStore('docs')).toThrow(/not connected/);
    await db.connect({ provider: 'memory' });
    const store = db.getStore('docs');
    await store.insert({ id: '1', vector: [1, 0], metadata: {} });
    expect(db.getStore('docs')).toBe(store);
    await expect(db.listCollections()).resolves.toEqual(['docs']);
    expect(() => db.getStore('')).toThrow(VectorStoreError);
  });
});
