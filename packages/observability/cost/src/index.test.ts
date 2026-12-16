import { describe, expect, it } from 'vitest';
import {
  CostError,
  createCostEngine,
  createInMemoryCostTracker,
} from './index';

describe('cost', () => {
  it('tracks costs by model and total', async () => {
    const tracker = createInMemoryCostTracker();
    await tracker.recordCost({
      id: '1',
      modelId: 'gpt-4o',
      promptTokens: 10,
      completionTokens: 5,
      cost: 0.01,
      currency: 'USD',
      timestamp: 1,
    });
    await tracker.recordCost({
      id: '2',
      modelId: 'gpt-4o',
      promptTokens: 10,
      completionTokens: 5,
      cost: 0.02,
      currency: 'USD',
      timestamp: 2,
    });
    await tracker.recordCost({
      id: '3',
      modelId: 'claude',
      promptTokens: 1,
      completionTokens: 1,
      cost: 0.005,
      currency: 'USD',
      timestamp: 3,
    });
    expect(await tracker.getTotalCost()).toBeCloseTo(0.035);
    expect(await tracker.getCostByModel('gpt-4o')).toBeCloseTo(0.03);
  });
  it('engine delegates and validates', async () => {
    const engine = createCostEngine();
    await engine.recordCost({
      id: '1',
      modelId: 'm',
      promptTokens: 1,
      completionTokens: 1,
      cost: 1,
      currency: 'USD',
      timestamp: 1,
    });
    expect(await engine.getTotalCost()).toBe(1);
    await expect(
      engine.recordCost({
        id: '',
        modelId: 'm',
        promptTokens: 1,
        completionTokens: 1,
        cost: 1,
        currency: 'USD',
        timestamp: 1,
      }),
    ).rejects.toBeInstanceOf(CostError);
  });
});
