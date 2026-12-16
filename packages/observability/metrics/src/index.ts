import { AITOOLKITError } from '@ai-toolkit/provider';

export type Metric = {
  readonly name: string;
  readonly value: number;
  readonly timestamp: number;
  readonly unit: string;
  readonly tags: Record<string, string>;
};

export interface MetricsAggregator {
  record(metric: Metric): Promise<void>;
  query(name: string): Promise<number>;
  list(): Promise<readonly Metric[]>;
}

export interface MetricsEngine {
  registerAggregator(name: string, aggregator: MetricsAggregator): void;
  getAggregator(name: string): MetricsAggregator | undefined;
  record(metric: Metric): Promise<void>;
  query(name: string): Promise<number>;
  list(): Promise<readonly Metric[]>;
}

export class MetricsError extends AITOOLKITError {
  constructor(message: string) {
    super({ name: 'AI_MetricsError', message });
  }
}

export function createInMemoryMetricsAggregator(): MetricsAggregator {
  const metrics: Metric[] = [];
  return {
    async record(metric) {
      if (!metric.name)
        throw new MetricsError('Metric name must be non-empty.');
      if (!Number.isFinite(metric.value))
        throw new MetricsError('Metric value must be finite.');
      metrics.push({ ...metric, tags: { ...metric.tags } });
    },
    async query(name) {
      return metrics
        .filter(m => m.name === name)
        .reduce((sum, m) => sum + m.value, 0);
    },
    async list() {
      return metrics.map(m => ({ ...m, tags: { ...m.tags } }));
    },
  };
}

export function createMetricsEngine(
  defaultAggregator: MetricsAggregator = createInMemoryMetricsAggregator(),
): MetricsEngine {
  const aggregators = new Map<string, MetricsAggregator>([
    ['default', defaultAggregator],
  ]);
  const resolve = () => aggregators.values().next().value ?? defaultAggregator;
  return {
    registerAggregator(name, aggregator) {
      if (!name) throw new MetricsError('Aggregator name must be non-empty.');
      aggregators.set(name, aggregator);
    },
    getAggregator: name => aggregators.get(name),
    async record(metric) {
      await Promise.all([...aggregators.values()].map(a => a.record(metric)));
    },
    query: name => resolve().query(name),
    list: () => resolve().list(),
  };
}
