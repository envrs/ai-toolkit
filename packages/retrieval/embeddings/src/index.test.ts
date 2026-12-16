import { describe, expect, it, vi } from 'vitest';
import { EmbeddingError, createEmbeddingEngine } from './index';

describe('createEmbeddingEngine', () => {
  it('delegates to a registered generator', async () => {
    const engine = createEmbeddingEngine();
    const generator = {
      generate: vi.fn(async (text: string) => ({
        id: 'e1',
        vector: [1],
        text,
      })),
      generateBatch: vi.fn(async (texts: string[]) =>
        texts.map((text, i) => ({ id: `e${i}`, vector: [i], text })),
      ),
    };
    engine.registerGenerator('mock', generator);
    expect(engine.getGenerator('mock')).toBe(generator);
    expect(engine.listGenerators()).toEqual(['mock']);

    await expect(
      engine.generate('hello', { modelId: 'm' }, 'mock'),
    ).resolves.toEqual({
      id: 'e1',
      vector: [1],
      text: 'hello',
    });
    await expect(
      engine.generateBatch(['a', 'b'], { modelId: 'm' }, 'mock'),
    ).resolves.toHaveLength(2);
  });

  it('uses the default/first generator when no name is given', async () => {
    const engine = createEmbeddingEngine({
      generate: async text => ({ id: 'd', vector: [0], text }),
      generateBatch: async texts =>
        texts.map(text => ({ id: 'd', vector: [0], text })),
    });
    await expect(engine.generate('hi')).resolves.toMatchObject({ id: 'd' });
  });

  it('validates missing generators and bad input', async () => {
    const engine = createEmbeddingEngine();
    await expect(engine.generate('x')).rejects.toBeInstanceOf(EmbeddingError);
    await expect(engine.generateBatch(['x'])).rejects.toThrow(
      /No embedding generator/,
    );
    expect(() =>
      engine.registerGenerator('', {
        generate: async () => ({ id: '1', vector: [], text: '' }),
        generateBatch: async () => [],
      }),
    ).toThrow(EmbeddingError);
  });
});
