import { describe, expect, it } from 'vitest';
import {
  ExperimentError,
  createExperimentTracker,
  createExperimentsEngine,
} from './index';

const draft = {
  id: 'exp-1',
  name: 'baseline',
  description: 'first run',
  metrics: {},
  status: 'draft' as const,
};

describe('createExperimentTracker', () => {
  it('starts and completes experiments with metrics', async () => {
    const tracker = createExperimentTracker();
    await tracker.start(draft);
    expect(await tracker.getExperiment('exp-1')).toMatchObject({
      status: 'running',
      metrics: {},
    });

    await tracker.complete('exp-1', { accuracy: 0.8 });
    expect(await tracker.getExperiment('exp-1')).toEqual({
      ...draft,
      status: 'completed',
      metrics: { accuracy: 0.8 },
    });
    expect(await tracker.listExperiments()).toHaveLength(1);
  });

  it('validates transitions, unknown ids, and metrics', async () => {
    const tracker = createExperimentTracker();
    await expect(tracker.complete('missing', {})).rejects.toThrow(/not found/);
    await tracker.start(draft);
    expect(() => tracker.start(draft)).rejects.toThrow(/already exists/);
    await expect(
      tracker.complete('exp-1', { accuracy: Number.NaN }),
    ).rejects.toThrow(ExperimentError);
    await tracker.complete('exp-1', { accuracy: 1 });
    await expect(tracker.complete('exp-1', { accuracy: 1 })).rejects.toThrow(
      /not running/,
    );
    await expect(
      tracker.start({ ...draft, id: '', name: 'x' }),
    ).rejects.toThrow(ExperimentError);
  });
});

describe('createExperimentsEngine', () => {
  it('delegates lifecycle calls to the active tracker', async () => {
    const engine = createExperimentsEngine();
    await engine.start(draft);
    await engine.complete('exp-1', { score: 1 });
    expect(await engine.getExperiment('exp-1')).toMatchObject({
      status: 'completed',
      metrics: { score: 1 },
    });
    expect(await engine.listExperiments()).toHaveLength(1);

    const custom = createExperimentTracker();
    engine.registerTracker('custom', custom);
    expect(engine.getTracker('custom')).toBe(custom);
    await engine.start({ ...draft, id: 'exp-2' });
    expect(await custom.getExperiment('exp-2')).toBeDefined();
    expect(() => engine.registerTracker('', custom)).toThrow(ExperimentError);
  });
});
