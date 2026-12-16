import { describe, expect, it } from 'vitest';
import {
  TelemetryError,
  createInMemoryTelemetryCollector,
  createTelemetryEngine,
} from './index';

describe('telemetry', () => {
  it('collects and queries events', async () => {
    const collector = createInMemoryTelemetryCollector();
    await collector.collect({
      id: '1',
      type: 'run.start',
      timestamp: 1,
      data: { a: 1 },
    });
    await collector.collect({
      id: '2',
      type: 'run.end',
      timestamp: 2,
      data: {},
    });
    await expect(collector.getEvents('run.start')).resolves.toEqual([
      { id: '1', type: 'run.start', timestamp: 1, data: { a: 1 } },
    ]);
  });

  it('engine fans out to collectors and validates', async () => {
    const engine = createTelemetryEngine();
    await engine.collect({ id: '1', type: 'x', timestamp: 1, data: {} });
    await expect(engine.getEvents('x')).resolves.toHaveLength(1);
    await expect(
      engine.collect({ id: '', type: 'x', timestamp: 1, data: {} }),
    ).rejects.toBeInstanceOf(TelemetryError);
  });
});
