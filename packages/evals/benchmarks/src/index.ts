export type Benchmark = {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly results: Record<string, number>;
};

export interface BenchmarkRunner {
  run(benchmark: Benchmark): Promise<Record<string, number>>;
}

export interface BenchmarksEngine {
  registerRunner(name: string, runner: BenchmarkRunner): void;
  getRunner(name: string): BenchmarkRunner | undefined;
  run(benchmark: Benchmark): Promise<Record<string, number>>;
}

export type BenchmarksEngineOptions = {
  readonly defaultRunner?: string;
};

export class BenchmarkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AI_BenchmarkError';
  }
}

export function createBenchmarksEngine(
  options: BenchmarksEngineOptions = {},
): BenchmarksEngine {
  const runners = new Map<string, BenchmarkRunner>();

  return {
    registerRunner(name, runner) {
      if (!name)
        throw new BenchmarkError('Benchmark runner name must be non-empty.');
      if (runners.has(name)) {
        throw new BenchmarkError(
          `Benchmark runner "${name}" already registered.`,
        );
      }
      runners.set(name, runner);
    },

    getRunner: name => runners.get(name),

    async run(benchmark) {
      if (!benchmark.id || !benchmark.name) {
        throw new BenchmarkError('Benchmark id and name must be non-empty.');
      }
      const runnerName = options.defaultRunner ?? benchmark.name;
      const runner = runners.get(runnerName) ?? runners.get(benchmark.name);
      if (!runner) {
        throw new BenchmarkError(
          `Benchmark runner "${runnerName}" is not registered.`,
        );
      }
      const results = await runner.run(benchmark);
      if (typeof results !== 'object' || results === null) {
        throw new BenchmarkError(
          'Benchmark runner must return a metrics object.',
        );
      }
      for (const [metric, value] of Object.entries(results)) {
        if (typeof value !== 'number' || !Number.isFinite(value)) {
          throw new BenchmarkError(
            `Benchmark runner returned non-numeric metric "${metric}".`,
          );
        }
      }
      return { ...results };
    },
  };
}
