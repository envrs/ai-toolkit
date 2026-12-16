import { describe, expect, it } from 'vitest';
import { MultimodalError, createMultimodalRuntime } from './index';

describe('createMultimodalRuntime', () => {
  it('registers and processes', async () => {
    const rt = createMultimodalRuntime();
    rt.registerProcessor({
      mediaType: 'text',
      process: async () => ({
        text: 'ok',
        confidence: 1,
        modalities: ['text'],
      }),
      async *processStream() {},
    });
    expect(rt.getProcessor('text')).toBeDefined();
    await expect(rt.process('text', { text: 'hi' })).resolves.toMatchObject({
      text: 'ok',
    });
  });
  it('throws for missing processor', async () => {
    const rt = createMultimodalRuntime();
    await expect(rt.process('image', {})).rejects.toBeInstanceOf(
      MultimodalError,
    );
  });
});
