export type Experiment = {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly metrics: Record<string, number>;
  readonly status: 'draft' | 'running' | 'completed';
};

export interface ExperimentTracker {
  start(experiment: Experiment): Promise<void>;
  complete(
    experimentId: string,
    metrics: Record<string, number>,
  ): Promise<void>;
  getExperiment(id: string): Promise<Experiment | undefined>;
  listExperiments(): Promise<readonly Experiment[]>;
}

export interface ExperimentsEngine {
  registerTracker(name: string, tracker: ExperimentTracker): void;
  getTracker(name: string): ExperimentTracker | undefined;
  start(experiment: Experiment): Promise<void>;
  complete(
    experimentId: string,
    metrics: Record<string, number>,
  ): Promise<void>;
  getExperiment(id: string): Promise<Experiment | undefined>;
  listExperiments(): Promise<readonly Experiment[]>;
}

export class ExperimentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AI_ExperimentError';
  }
}

function validateMetrics(metrics: Record<string, number>): void {
  for (const [name, value] of Object.entries(metrics)) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new ExperimentError(`Metric "${name}" must be a finite number.`);
    }
  }
}

export function createExperimentTracker(): ExperimentTracker {
  const experiments = new Map<string, Experiment>();

  return {
    async start(experiment) {
      if (!experiment.id || !experiment.name) {
        throw new ExperimentError('Experiment id and name must be non-empty.');
      }
      if (experiments.has(experiment.id)) {
        throw new ExperimentError(
          `Experiment "${experiment.id}" already exists.`,
        );
      }
      validateMetrics(experiment.metrics);
      experiments.set(experiment.id, {
        ...experiment,
        metrics: { ...experiment.metrics },
        status: 'running',
      });
    },

    async complete(experimentId, metrics) {
      const existing = experiments.get(experimentId);
      if (!existing) {
        throw new ExperimentError(`Experiment "${experimentId}" not found.`);
      }
      if (existing.status !== 'running') {
        throw new ExperimentError(
          `Experiment "${experimentId}" is not running (status: ${existing.status}).`,
        );
      }
      validateMetrics(metrics);
      experiments.set(experimentId, {
        ...existing,
        metrics: { ...metrics },
        status: 'completed',
      });
    },

    async getExperiment(id) {
      const experiment = experiments.get(id);
      return experiment
        ? { ...experiment, metrics: { ...experiment.metrics } }
        : undefined;
    },

    async listExperiments() {
      return [...experiments.values()].map(experiment => ({
        ...experiment,
        metrics: { ...experiment.metrics },
      }));
    },
  };
}

export function createExperimentsEngine(
  defaultTracker: ExperimentTracker = createExperimentTracker(),
): ExperimentsEngine {
  const trackers = new Map<string, ExperimentTracker>([
    ['default', defaultTracker],
  ]);
  const resolve = (): ExperimentTracker =>
    [...trackers.values()].at(-1) ?? defaultTracker;

  return {
    registerTracker(name, tracker) {
      if (!name) {
        throw new ExperimentError('Experiment tracker name must be non-empty.');
      }
      trackers.set(name, tracker);
    },
    getTracker: name => trackers.get(name),
    start: experiment => resolve().start(experiment),
    complete: (experimentId, metrics) =>
      resolve().complete(experimentId, metrics),
    getExperiment: id => resolve().getExperiment(id),
    listExperiments: () => resolve().listExperiments(),
  };
}
