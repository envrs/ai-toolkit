import { describe, expect, it } from 'vitest';
import {
  ScorerError,
  createContainsScorer,
  createExactMatchScorer,
  createScorersEngine,
} from './index';

describe('built-in scorers', () => {
  it('scores exact matches deterministically', async () => {
    const scorer = createExactMatchScorer();
    await expect(
      scorer.score(
        { actual: 'Paris', expected: 'Paris' },
        { metric: 'accuracy', threshold: 1 },
      ),
    ).resolves.toEqual({ metric: 'accuracy', value: 1, passed: true });
    await expect(
      scorer.score(
        { output: 'London', expected: 'Paris' },
        { metric: 'accuracy', threshold: 0.5 },
      ),
    ).resolves.toEqual({ metric: 'accuracy', value: 0, passed: false });
  });

  it('scores substring containment case-insensitively', async () => {
    const scorer = createContainsScorer();
    await expect(
      scorer.score(
        { actual: 'The capital is Paris', expected: 'paris' },
        { metric: 'contains', threshold: 1 },
      ),
    ).resolves.toEqual({ metric: 'contains', value: 1, passed: true });
    await expect(
      scorer.score(
        { actual: 'nothing', expected: '' },
        { metric: 'contains', threshold: 0 },
      ),
    ).resolves.toMatchObject({ value: 0 });
  });
});

describe('createScorersEngine', () => {
  it('resolves built-in and custom scorers instead of random values', async () => {
    const engine = createScorersEngine();
    expect(engine.listScorers()).toEqual(['exact', 'contains']);
    expect(engine.getScorer('exact')).toBeDefined();

    const first = await engine.score(
      { actual: 'yes', expected: 'yes' },
      { metric: 'm', threshold: 1 },
    );
    const second = await engine.score(
      { actual: 'yes', expected: 'yes' },
      { metric: 'm', threshold: 1 },
    );
    expect(first).toEqual(second);

    await expect(
      engine.score(
        { actual: 'hello world', expected: 'WORLD' },
        { metric: 'm', scorer: 'contains', threshold: 1 },
      ),
    ).resolves.toMatchObject({ passed: true });
  });

  it('uses a configured default scorer and custom registered scorers', async () => {
    const engine = createScorersEngine({ defaultScorer: 'contains' });
    await expect(
      engine.score(
        { actual: 'abc', expected: 'b' },
        { metric: 'm', threshold: 1 },
      ),
    ).resolves.toMatchObject({ passed: true });

    engine.registerScorer('always-half', {
      score: async (_data, config) => ({
        metric: config.metric,
        value: 0.5,
        passed: false,
      }),
    });
    await expect(
      engine.score({}, { metric: 'x', scorer: 'always-half', threshold: 0.4 }),
    ).resolves.toEqual({ metric: 'x', value: 0.5, passed: false });
  });

  it('validates config, unknown scorers, duplicates, and scorer values', async () => {
    const engine = createScorersEngine();
    await expect(
      engine.score({}, { metric: '', threshold: 0.5 }),
    ).rejects.toThrow(ScorerError);
    await expect(
      engine.score({}, { metric: 'm', threshold: Number.NaN }),
    ).rejects.toThrow(ScorerError);
    await expect(
      engine.score({}, { metric: 'm', scorer: 'missing', threshold: 0.5 }),
    ).rejects.toThrow(/not registered/);

    expect(() => engine.registerScorer('', createExactMatchScorer())).toThrow(
      ScorerError,
    );
    engine.registerScorer('custom', createExactMatchScorer());
    expect(() =>
      engine.registerScorer('custom', createExactMatchScorer()),
    ).toThrow(/already registered/);
    engine.registerScorer('bad', {
      score: async (_data, config) => ({
        metric: config.metric,
        value: Number.NaN,
        passed: false,
      }),
    });
    await expect(
      engine.score({}, { metric: 'm', scorer: 'bad', threshold: 0 }),
    ).rejects.toThrow(/non-numeric/);
  });
});
