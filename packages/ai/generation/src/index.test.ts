import { describe, expect, it } from 'vitest';
import { GenerationError, createGenerationEngine } from './index';

describe('createGenerationEngine', () => {
  it('registers and generates', async () => {
    const engine = createGenerationEngine();
    engine.registerGenerator('m', {
      generate: async config => ({
        text: `hi:${config.prompt}`,
        modelId: config.modelId,
        usage: { promptTokens: 1, completionTokens: 1 },
      }),
      async *stream() {
        /* noop */
      },
    });
    expect(engine.getGenerator('m')).toBeDefined();
    expect(engine.listGenerators()).toHaveLength(1);
    await expect(
      engine.generate({ modelId: 'm', prompt: 'p' }),
    ).resolves.toMatchObject({ text: 'hi:p' });
  });
  it('throws for unknown model', async () => {
    const engine = createGenerationEngine();
    await expect(
      engine.generate({ modelId: 'x', prompt: 'p' }),
    ).rejects.toBeInstanceOf(GenerationError);
    expect(() =>
      engine.registerGenerator('', {
        generate: async () => ({
          text: '',
          modelId: '',
          usage: { promptTokens: 0, completionTokens: 0 },
        }),
        async *stream() {},
      }),
    ).toThrow(GenerationError);
  });
});
