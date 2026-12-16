import { describe, expect, it } from 'vitest';
import { RerankingError, createRerankingEngine } from './index';

describe('createRerankingEngine', () => {
  it('reranks, sorts by relevance, and applies topK', async () => {
    const engine = createRerankingEngine();
    engine.registerReranker('simple', {
      rerank: async (_query, results) =>
        results.map(result => ({
          ...result,
          relevance: result.score * 2,
        })),
    });

    const results = await engine.rerank(
      'hello',
      [
        { id: 'b', score: 0.4, relevance: 0 },
        { id: 'a', score: 0.8, relevance: 0 },
      ],
      { modelId: 'm', topK: 1 },
      'simple',
    );
    expect(results).toEqual([{ id: 'a', score: 0.8, relevance: 1.6 }]);
  });

  it('validates missing rerankers and bad input', async () => {
    const engine = createRerankingEngine();
    await expect(
      engine.rerank('q', [], { modelId: 'm', topK: 1 }),
    ).rejects.toBeInstanceOf(RerankingError);
    engine.registerReranker('r', { rerank: async (_q, r) => r });
    await expect(
      engine.rerank('', [], { modelId: 'm', topK: 1 }, 'r'),
    ).rejects.toThrow(RerankingError);
    await expect(
      engine.rerank('q', [], { modelId: 'm', topK: 0 }, 'r'),
    ).rejects.toThrow(/topK/);
  });
});
