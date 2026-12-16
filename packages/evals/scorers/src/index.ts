export type ScorerConfig = {
  readonly metric: string;
  /** Registered scorer name. Defaults to the engine's default scorer. */
  readonly scorer?: string;
  readonly threshold: number;
};

export type Score = {
  readonly metric: string;
  readonly value: number;
  readonly passed: boolean;
};

export interface Scorer {
  score(data: Record<string, unknown>, config: ScorerConfig): Promise<Score>;
}

export interface ScorersEngine {
  registerScorer(name: string, scorer: Scorer): void;
  getScorer(name: string): Scorer | undefined;
  listScorers(): readonly string[];
  score(data: Record<string, unknown>, config: ScorerConfig): Promise<Score>;
}

export type ScorersEngineOptions = {
  readonly defaultScorer?: string;
  /** Threshold above which a scorer value passes. Default: 0.5. */
  readonly defaultThreshold?: number;
};

export class ScorerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AI_ScorerError';
  }
}

function assertConfig(config: ScorerConfig): void {
  if (!config.metric) throw new ScorerError('Score metric must be non-empty.');
  if (!Number.isFinite(config.threshold)) {
    throw new ScorerError('Score threshold must be finite.');
  }
}

export function createExactMatchScorer(): Scorer {
  return {
    async score(data, config) {
      assertConfig(config);
      const actual = data.actual ?? data.output;
      const expected = data.expected;
      const value = actual === expected && actual !== undefined ? 1 : 0;
      return {
        metric: config.metric,
        value,
        passed: value >= config.threshold,
      };
    },
  };
}

export function createContainsScorer(): Scorer {
  return {
    async score(data, config) {
      assertConfig(config);
      const actual = String(data.actual ?? data.output ?? '');
      const expected = String(data.expected ?? '');
      const value =
        expected.length > 0 &&
        actual.toLowerCase().includes(expected.toLowerCase())
          ? 1
          : 0;
      return {
        metric: config.metric,
        value,
        passed: value >= config.threshold,
      };
    },
  };
}

export function createScorersEngine(
  options: ScorersEngineOptions = {},
): ScorersEngine {
  const scorers = new Map<string, Scorer>([
    ['exact', createExactMatchScorer()],
    ['contains', createContainsScorer()],
  ]);
  const defaultScorer = options.defaultScorer ?? 'exact';

  return {
    registerScorer(name, scorer) {
      if (!name) throw new ScorerError('Scorer name must be non-empty.');
      if (scorers.has(name) && name !== 'exact' && name !== 'contains') {
        throw new ScorerError(`Scorer "${name}" is already registered.`);
      }
      scorers.set(name, scorer);
    },

    getScorer: name => scorers.get(name),

    listScorers: () => [...scorers.keys()],

    async score(data, config) {
      assertConfig(config);
      const name = config.scorer ?? defaultScorer;
      const scorer = scorers.get(name);
      if (!scorer) throw new ScorerError(`Scorer "${name}" is not registered.`);
      const result = await scorer.score(data, config);
      if (!Number.isFinite(result.value)) {
        throw new ScorerError(`Scorer "${name}" returned a non-numeric value.`);
      }
      return {
        metric: config.metric,
        value: result.value,
        passed: result.passed === true,
      };
    },
  };
}
