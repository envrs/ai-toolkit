import { describe, expect, it } from 'vitest';
import { ReasoningError, createReasoningEngine } from './index';

describe('createReasoningEngine', () => {
  it('registers and reasons', async () => {
    const engine = createReasoningEngine();
    engine.registerReasoner('m', {
      reason: async () => [{ step: 1, reasoning: 'r', conclusion: 'c' }],
      async *stream() {},
    });
    await expect(engine.reason('q', { modelId: 'm' })).resolves.toHaveLength(1);
    expect(engine.listReasoners()).toHaveLength(1);
  });
  it('throws for missing reasoner', async () => {
    const engine = createReasoningEngine();
    await expect(engine.reason('q', { modelId: 'x' })).rejects.toBeInstanceOf(
      ReasoningError,
    );
  });
});
