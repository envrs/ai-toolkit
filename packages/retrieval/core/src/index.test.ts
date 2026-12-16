import { describe, expect, it, vi } from 'vitest';
import { RetrievalError, createRetrievalEngine } from './index';

describe('createRetrievalEngine', () => {
  it('returns filtered, ranked results from the named retriever', async () => {
    const engine = createRetrievalEngine();
    const retrieve = vi.fn(async () => [
      { id: 'b', content: 'beta', score: 0.4, metadata: { tenant: 'acme' } },
      { id: 'a', content: 'alpha', score: 0.9, metadata: { tenant: 'acme' } },
      { id: 'c', content: 'gamma', score: 0.2, metadata: { tenant: 'other' } },
    ]);
    engine.registerRetriever('docs', { retrieve });
    expect(engine.getRetriever('docs')).toBeDefined();
    expect(engine.listRetrievers()).toEqual(['docs']);

    await expect(
      engine.retrieve(
        'alpha',
        { topK: 5, minScore: 0.3, filter: { tenant: 'acme' } },
        'docs',
      ),
    ).resolves.toEqual([
      { id: 'a', content: 'alpha', score: 0.9, metadata: { tenant: 'acme' } },
      { id: 'b', content: 'beta', score: 0.4, metadata: { tenant: 'acme' } },
    ]);
    expect(retrieve).toHaveBeenCalled();
  });

  it('uses the first registered retriever by default and applies topK', async () => {
    const engine = createRetrievalEngine();
    engine.registerRetriever('first', {
      retrieve: async () => [
        { id: '1', content: '1', score: 0.9, metadata: {} },
        { id: '2', content: '2', score: 0.8, metadata: {} },
      ],
    });
    await expect(
      engine.retrieve('q', { topK: 1, minScore: 0 }),
    ).resolves.toEqual([{ id: '1', content: '1', score: 0.9, metadata: {} }]);
  });

  it('validates config, query, and missing retrievers', async () => {
    const engine = createRetrievalEngine();
    await expect(
      engine.retrieve('q', { topK: 1, minScore: 0 }),
    ).rejects.toThrow(/No retriever/);
    engine.registerRetriever('docs', { retrieve: async () => [] });
    await expect(
      engine.retrieve('', { topK: 1, minScore: 0 }, 'docs'),
    ).rejects.toThrow(RetrievalError);
    await expect(
      engine.retrieve('q', { topK: 0, minScore: 0 }, 'docs'),
    ).rejects.toThrow(RetrievalError);
    await expect(
      engine.retrieve('q', { topK: 1, minScore: 0 }, 'missing'),
    ).rejects.toThrow(/not registered/);
    expect(() =>
      engine.registerRetriever('', { retrieve: async () => [] }),
    ).toThrow(RetrievalError);
    expect(() =>
      engine.registerRetriever('docs', { retrieve: async () => [] }),
    ).toThrow(/already registered/);
  });
});
