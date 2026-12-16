import { describe, expect, it } from 'vitest';
import {
  MetricsError,
  createInMemoryMetricsAggregator,
  createMetricsEngine,
} from './index';

describe('metrics', () => {
  it('records and aggregates metrics', async () => {
    const agg = createInMemoryMetricsAggregator();
    await agg.record({
      name: 'latency',
      value: 10,
      timestamp: 1,
      unit: 'ms',
      tags: {},
    });
    await agg.record({
      name: 'latency',
      value: 20,
      timestamp: 2,
      unit: 'ms',
      tags: {},
    });
    expect(await agg.query('latency')).toBe(30);
    expect(await agg.list()).toHaveLength(2);
  });
  it('engine delegates and validates', async () => {
    const engine = createMetricsEngine();
    await engine.record({
      name: 'cost',
      value: 1,
      timestamp: 1,
      unit: 'usd',
      tags: {},
    });
    expect(await engine.query('cost')).toBe(1);
    await expect(
      engine.record({ name: '', value: 1, timestamp: 1, unit: 'x', tags: {} }),
    ).rejects.toBeInstanceOf(MetricsError);
  });
});
