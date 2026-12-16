import { describe, expect, it } from 'vitest';
import {
  SemanticMemoryError,
  cosineSimilarity,
  createInMemorySemanticStore,
  createSemanticMemory,
} from './index';

describe('cosineSimilarity', () => {
  it('computes cosine similarity and validates dimensions', () => {
    expect(cosineSimilarity([1, 0], [1, 0])).toBe(1);
    expect(cosineSimilarity([1, 0], [0, 1])).toBe(0);
    expect(cosineSimilarity([1, 0], [-1, 0])).toBe(-1);
    expect(cosineSimilarity([0, 0], [1, 0])).toBe(0);
    expect(() => cosineSimilarity([], [])).toThrow(SemanticMemoryError);
    expect(() => cosineSimilarity([1], [1, 2])).toThrow(SemanticMemoryError);
    expect(() => cosineSimilarity([Number.NaN], [1])).toThrow(
      SemanticMemoryError,
    );
  });
});

describe('createSemanticMemory', () => {
  it('recalls entries ranked by cosine similarity using an embedder', async () => {
    const vectors: Record<string, number[]> = {
      cat: [1, 0],
      dog: [0.8, 0.2],
      car: [0, 1],
    };
    const memory = createSemanticMemory(
      createInMemorySemanticStore({ embed: text => vectors[text]! }),
    );
    await memory.remember({
      id: 'cat',
      content: 'A cat',
      embedding: [1, 0],
      metadata: {},
    });
    await memory.remember({
      id: 'dog',
      content: 'A dog',
      embedding: [0.8, 0.2],
      metadata: {},
    });
    await memory.remember({
      id: 'car',
      content: 'A car',
      embedding: [0, 1],
      metadata: {},
    });

    const results = await memory.recall('dog', 2);
    expect(results.map(result => result.id)).toEqual(['dog', 'cat']);
    expect(results[0]!.score).toBeCloseTo(1, 5);
    expect(await memory.recall('dog', 1)).toHaveLength(1);

    await memory.forget('dog');
    expect(
      (await memory.recall('dog', 5)).map(result => result.id),
    ).not.toContain('dog');
  });

  it('falls back to lexical scoring when no embedder is configured', async () => {
    const memory = createSemanticMemory(
      createInMemorySemanticStore({ similarityThreshold: 0.1 }),
    );
    await memory.remember({
      id: 'a',
      content: 'vector databases and retrieval',
      embedding: [1, 0],
      metadata: {},
    });
    await memory.remember({
      id: 'b',
      content: 'cooking recipes',
      embedding: [0, 1],
      metadata: {},
    });

    const results = await memory.recall('vector retrieval', 5);
    expect(results.map(result => result.id)).toEqual(['a']);
    expect(results[0]!.score).toBeGreaterThan(0);
  });

  it('validates entries, dimensions, topK, and thresholds', async () => {
    const store = createInMemorySemanticStore();
    expect(() =>
      createInMemorySemanticStore({ similarityThreshold: 2 }),
    ).toThrow(SemanticMemoryError);
    await expect(
      store.insert({ id: '', content: 'x', embedding: [1], metadata: {} }),
    ).rejects.toThrow(SemanticMemoryError);
    await expect(
      store.insert({
        id: 'a',
        content: 'x',
        embedding: [1, 0],
        metadata: {},
      }),
    ).resolves.toBeUndefined();
    await expect(
      store.insert({ id: 'b', content: 'y', embedding: [1], metadata: {} }),
    ).rejects.toThrow(/dimension mismatch/);
    await expect(store.search('x', 0)).rejects.toBeInstanceOf(
      SemanticMemoryError,
    );
  });

  it('allows updating an entry with the same id', async () => {
    const memory = createSemanticMemory();
    await memory.remember({
      id: 'a',
      content: 'old',
      embedding: [1, 0],
      metadata: {},
    });
    await memory.remember({
      id: 'a',
      content: 'new',
      embedding: [1, 0],
      metadata: {},
    });
    expect((await memory.recall('new', 1))[0]?.content).toBe('new');
  });
});
