import { describe, expect, it } from 'vitest';
import { RAGError, createRAGEngine, createRAGPipeline } from './index';

describe('createRAGPipeline', () => {
  it('retrieves docs and synthesizes an answer with sources', async () => {
    const pipeline = createRAGPipeline({
      retrieve: async query => [`doc about ${query}`, 'second doc'],
      synthesize: async (query, docs) => `${query}:${docs.length}`,
    });
    await expect(pipeline.run('ai')).resolves.toEqual({
      query: 'ai',
      retrievedDocs: ['doc about ai', 'second doc'],
      generatedAnswer: 'ai:2',
      sources: ['source:1', 'source:2'],
    });
  });

  it('uses default synthesis and validates empty query', async () => {
    const pipeline = createRAGPipeline({ retrieve: async () => [] });
    const result = await pipeline.run('unknown');
    expect(result.generatedAnswer).toMatch(/No relevant context/);
    expect(result.sources).toEqual([]);
    await expect(pipeline.run('')).rejects.toBeInstanceOf(RAGError);
  });
});

describe('createRAGEngine', () => {
  it('registers and runs named pipelines', async () => {
    const engine = createRAGEngine();
    const pipeline = createRAGPipeline({ retrieve: async () => ['doc'] });
    engine.registerPipeline('docs', pipeline);
    expect(engine.getPipeline('docs')).toBe(pipeline);
    await expect(engine.run('q', 'docs')).resolves.toMatchObject({
      retrievedDocs: ['doc'],
    });
    await expect(engine.run('q', 'missing')).rejects.toThrow(/not registered/);
  });

  it('fails when no pipeline is registered', async () => {
    const engine = createRAGEngine();
    await expect(engine.run('q')).rejects.toBeInstanceOf(RAGError);
  });
});
