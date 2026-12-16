import { describe, expect, it, vi } from 'vitest';
import { BenchmarkError, createBenchmarksEngine } from './index';

const benchmark = {
  id: 'bench-1',
  name: 'latency',
  description: 'p95 latency',
  results: { latencyMs: 100 },
};

describe('createBenchmarksEngine', () => {
  it('runs the registered runner for the benchmark', async () => {
    const engine = createBenchmarksEngine();
    const runner = { run: vi.fn(async () => ({ latencyMs: 42 })) };
    engine.registerRunner('latency', runner);
    expect(engine.getRunner('latency')).toBe(runner);

    await expect(engine.run(benchmark)).resolves.toEqual({ latencyMs: 42 });
    expect(runner.run).toHaveBeenCalledWith(benchmark);
  });

  it('uses the configured default runner before name fallback', async () => {
    const engine = createBenchmarksEngine({ defaultRunner: 'generic' });
    engine.registerRunner('generic', {
      run: async () => ({ score: 1 }),
    });
    await expect(engine.run(benchmark)).resolves.toEqual({ score: 1 });
  });

  it('fails when no runner is registered and validates results', async () => {
    const engine = createBenchmarksEngine();
    await expect(engine.run(benchmark)).rejects.toBeInstanceOf(BenchmarkError);

    expect(() => engine.registerRunner('', { run: async () => ({}) })).toThrow(
      BenchmarkError,
    );
    engine.registerRunner('latency', { run: async () => ({ latencyMs: 1 }) });
    expect(() =>
      engine.registerRunner('latency', { run: async () => ({}) }),
    ).toThrow(/already registered/);
    await expect(engine.run({ ...benchmark, id: '' })).rejects.toThrow(
      BenchmarkError,
    );

    const invalid = createBenchmarksEngine();
    invalid.registerRunner('latency', {
      run: async () => ({ latencyMs: Number.NaN }),
    });
    await expect(invalid.run(benchmark)).rejects.toThrow(/non-numeric/);
  });
});
