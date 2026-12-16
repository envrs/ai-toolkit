import { describe, expect, it } from 'vitest';
import {
  RegressionError,
  createRegressionDetector,
  createRegressionEngine,
} from './index';

function metricsStore(store: Record<string, Record<string, number>>) {
  return (id: string) => store[id];
}

describe('createRegressionDetector', () => {
  it('detects degradation below the baseline threshold', async () => {
    const detector = createRegressionDetector({
      getMetrics: metricsStore({
        base: { accuracy: 0.9 },
        current: { accuracy: 0.7 },
      }),
      baselineExperimentId: 'base',
      threshold: 0.1,
    });

    const result = await detector.detect('current');
    expect(result.regressionDetected).toBe(true);
    expect(result.degradation).toBeCloseTo(0.2222, 3);
    expect(result.previousMetrics).toEqual({ accuracy: 0.9 });
  });

  it('does not flag improvements or changes within threshold', async () => {
    const detector = createRegressionDetector({
      getMetrics: metricsStore({
        base: { accuracy: 0.8, latency: 100 },
        current: { accuracy: 0.81, latency: 104 },
      }),
      baselineExperimentId: 'base',
      threshold: 0.05,
      directions: { latency: 'lower-is-better' },
    });

    const result = await detector.detect('current');
    expect(result.regressionDetected).toBe(false);
    expect(result.degradation).toBeCloseTo(0.04);

    const lowerIsWorse = createRegressionDetector({
      getMetrics: metricsStore({
        base: { latency: 100 },
        current: { latency: 140 },
      }),
      baselineExperimentId: 'base',
      direction: 'lower-is-better',
      threshold: 0.05,
    });
    const degraded = await lowerIsWorse.detect('current');
    expect(degraded.regressionDetected).toBe(true);
    expect(degraded.degradation).toBeCloseTo(0.4);
  });

  it('handles metric direction overrides and missing metrics', async () => {
    const detector = createRegressionDetector({
      getMetrics: metricsStore({
        base: { latency: 100, accuracy: 0.9 },
        current: { latency: 120, accuracy: 0.9 },
      }),
      baselineExperimentId: 'base',
      directions: { latency: 'lower-is-better' },
      threshold: 0.1,
    });
    const result = await detector.detect('current');
    expect(result.degradation).toBeCloseTo(0.2);

    await expect(detector.detect('missing')).rejects.toThrow(/no metrics/);
    await expect(detector.detect('')).rejects.toThrow(RegressionError);
  });

  it('validates thresholds and missing baseline metrics', async () => {
    expect(() =>
      createRegressionDetector({
        getMetrics: metricsStore({}),
        baselineExperimentId: 'base',
        threshold: -1,
      }),
    ).toThrow(RegressionError);

    const detector = createRegressionDetector({
      getMetrics: metricsStore({ current: { score: 1 } }),
      baselineExperimentId: 'base',
    });
    await expect(detector.detect('current')).rejects.toThrow(/Baseline/);
  });
});

describe('createRegressionEngine', () => {
  it('delegates to registered or default detectors and fails when empty', async () => {
    const empty = createRegressionEngine();
    await expect(empty.detect('x')).rejects.toBeInstanceOf(RegressionError);

    const detector = {
      detect: async (experimentId: string) => ({
        experimentId,
        regressionDetected: false,
        degradation: 0,
        previousMetrics: {},
      }),
    };
    const engine = createRegressionEngine();
    engine.registerDetector('custom', detector);
    expect(engine.getDetector('custom')).toBe(detector);
    await expect(engine.detect('exp-1')).resolves.toMatchObject({
      experimentId: 'exp-1',
    });
    expect(() => engine.registerDetector('', detector)).toThrow(
      RegressionError,
    );
  });
});
