export type RegressionResult = {
  readonly experimentId: string;
  readonly regressionDetected: boolean;
  readonly degradation: number;
  readonly previousMetrics: Record<string, number>;
};

export interface RegressionDetector {
  detect(experimentId: string): Promise<RegressionResult>;
}

export interface RegressionEngine {
  registerDetector(name: string, detector: RegressionDetector): void;
  getDetector(name: string): RegressionDetector | undefined;
  detect(experimentId: string): Promise<RegressionResult>;
}

export type MetricDirection = 'higher-is-better' | 'lower-is-better';

export type RegressionDetectorOptions = {
  /** Metrics for an experiment (or its baseline when called with that id). */
  readonly getMetrics: (
    experimentId: string,
  ) =>
    | Promise<Record<string, number> | undefined>
    | Record<string, number>
    | undefined;
  /** Experiment id used as the baseline for every detect() call. */
  readonly baselineExperimentId: string;
  /** Allowed relative degradation before flagging a regression. Default: 0.05. */
  readonly threshold?: number;
  /** Metric direction. Default: 'higher-is-better'. */
  readonly direction?: MetricDirection;
  /** Optional per-metric direction overrides. */
  readonly directions?: Readonly<Record<string, MetricDirection>>;
};

export class RegressionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AI_RegressionError';
  }
}

export function createRegressionDetector(
  options: RegressionDetectorOptions,
): RegressionDetector {
  const threshold = options.threshold ?? 0.05;
  if (!Number.isFinite(threshold) || threshold < 0) {
    throw new RegressionError(
      'Regression threshold must be a non-negative number.',
    );
  }

  return {
    async detect(experimentId) {
      if (!experimentId) {
        throw new RegressionError('Experiment id must be non-empty.');
      }
      const current = await options.getMetrics(experimentId);
      if (!current) {
        throw new RegressionError(
          `Experiment "${experimentId}" has no metrics.`,
        );
      }
      const baseline = await options.getMetrics(options.baselineExperimentId);
      if (!baseline) {
        throw new RegressionError(
          `Baseline experiment "${options.baselineExperimentId}" has no metrics.`,
        );
      }

      let degradation = 0;
      for (const [metric, previous] of Object.entries(baseline)) {
        const value = current[metric];
        if (value === undefined) continue;
        const direction =
          options.directions?.[metric] ??
          options.direction ??
          'higher-is-better';
        if (previous === 0) {
          if (direction === 'higher-is-better' && value < 0) {
            degradation = Math.max(degradation, 1);
          }
          continue;
        }
        const relative =
          direction === 'higher-is-better'
            ? (previous - value) / Math.abs(previous)
            : (value - previous) / Math.abs(previous);
        degradation = Math.max(degradation, Math.max(0, relative));
      }

      return {
        experimentId,
        regressionDetected: degradation > threshold,
        degradation,
        previousMetrics: { ...baseline },
      };
    },
  };
}

export function createRegressionEngine(
  defaultDetector?: RegressionDetector,
): RegressionEngine {
  const detectors = new Map<string, RegressionDetector>();
  if (defaultDetector) detectors.set('default', defaultDetector);
  const resolve = (): RegressionDetector | undefined =>
    defaultDetector ?? detectors.values().next().value;

  return {
    registerDetector(name, detector) {
      if (!name) throw new RegressionError('Detector name must be non-empty.');
      detectors.set(name, detector);
    },
    getDetector: name => detectors.get(name),
    async detect(experimentId) {
      const detector = resolve();
      if (!detector) {
        throw new RegressionError('No regression detector is registered.');
      }
      return detector.detect(experimentId);
    },
  };
}
