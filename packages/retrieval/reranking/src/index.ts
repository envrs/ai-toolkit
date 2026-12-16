import { AITOOLKITError } from '@ai-toolkit/provider';

export type RerankConfig = {
  readonly modelId: string;
  readonly topK: number;
};

export type RerankResult = {
  readonly id: string;
  readonly score: number;
  readonly relevance: number;
};

export interface Reranker {
  rerank(
    query: string,
    results: readonly RerankResult[],
    config: RerankConfig,
  ): Promise<readonly RerankResult[]>;
}

export interface RerankingEngine {
  registerReranker(name: string, reranker: Reranker): void;
  getReranker(name: string): Reranker | undefined;
  listRerankers(): readonly string[];
  rerank(
    query: string,
    results: readonly RerankResult[],
    config: RerankConfig,
    rerankerName?: string,
  ): Promise<readonly RerankResult[]>;
}

export class RerankingError extends AITOOLKITError {
  constructor(message: string) {
    super({ name: 'AI_RerankingError', message });
  }
}

export function createRerankingEngine(
  defaultReranker?: Reranker,
): RerankingEngine {
  const rerankers = new Map<string, Reranker>();
  if (defaultReranker) rerankers.set('default', defaultReranker);

  const resolve = (name?: string): Reranker => {
    const reranker = name
      ? rerankers.get(name)
      : (rerankers.get('default') ?? rerankers.values().next().value);
    if (!reranker) {
      throw new RerankingError(
        name
          ? `Reranker "${name}" is not registered.`
          : 'No reranker is registered.',
      );
    }
    return reranker;
  };

  return {
    registerReranker(name, reranker) {
      if (!name) throw new RerankingError('Reranker name must be non-empty.');
      if (rerankers.has(name)) {
        throw new RerankingError(`Reranker "${name}" is already registered.`);
      }
      rerankers.set(name, reranker);
    },
    getReranker: name => rerankers.get(name),
    listRerankers: () => [...rerankers.keys()],
    async rerank(query, results, config, name) {
      if (typeof query !== 'string' || query.trim().length === 0) {
        throw new RerankingError('Rerank query must be a non-empty string.');
      }
      if (!Number.isInteger(config.topK) || config.topK < 1) {
        throw new RerankingError('topK must be a positive integer.');
      }
      const reranked = await resolve(name).rerank(query, results, config);
      return [...reranked]
        .sort(
          (a, b) =>
            b.relevance - a.relevance ||
            b.score - a.score ||
            a.id.localeCompare(b.id),
        )
        .slice(0, config.topK)
        .map(result => ({ ...result }));
    },
  };
}
