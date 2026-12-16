import { describe, expect, it } from 'vitest';
import { StructuredError, createStructuredEngine } from './index';

describe('createStructuredEngine', () => {
  it('registers and generates', async () => {
    const engine = createStructuredEngine();
    engine.registerGenerator('m', {
      generate: async <T>() => ({
        data: { ok: true } as T,
        modelId: 'm',
        usage: { promptTokens: 1, completionTokens: 1 },
      }),
      async *stream() {},
    });
    const result = await engine.generate<{ ok: boolean }>({
      modelId: 'm',
      prompt: 'p',
      schema: {} as any,
    });
    expect(result.data.ok).toBe(true);
  });
  it('throws for missing generator', async () => {
    const engine = createStructuredEngine();
    await expect(
      engine.generate({ modelId: 'x', prompt: 'p', schema: {} as any }),
    ).rejects.toBeInstanceOf(StructuredError);
  });
});
