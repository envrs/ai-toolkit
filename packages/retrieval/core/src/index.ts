import { AITOOLKITError } from '@ai-toolkit/provider';

export type RetrievalConfig = {
  readonly topK: number;
  readonly minScore: number;
  readonly filter?: Record<string, unknown>;
};

export type RetrievalResult = {
  readonly id: string;
  readonly content: string;
  readonly score: number;
  readonly metadata: Record<string, unknown>;
};

export interface Retriever {
  retrieve(
    query: string,
    config: RetrievalConfig,
  ): Promise<readonly RetrievalResult[]>;
}

export interface RetrievalEngine {
  registerRetriever(name: string, retriever: Retriever): void;
  getRetriever(name: string): Retriever | undefined;
  listRetrievers(): readonly string[];
  retrieve(
    query: string,
    config: RetrievalConfig,
    retrieverName?: string,
  ): Promise<readonly RetrievalResult[]>;
}

export class RetrievalError extends AITOOLKITError {
  constructor(message: string) {
    super({ name: 'AI_RetrievalError', message });
  }
}

function validateConfig(config: RetrievalConfig): void {
  if (!Number.isInteger(config.topK) || config.topK < 1) {
    throw new RetrievalError('topK must be a positive integer.');
  }
  if (!Number.isFinite(config.minScore)) {
    throw new RetrievalError('minScore must be a finite number.');
  }
}

export function createRetrievalEngine(): RetrievalEngine {
  const retrievers = new Map<string, Retriever>();

  return {
    registerRetriever(name, retriever) {
      if (!name) throw new RetrievalError('Retriever name must be non-empty.');
      if (retrievers.has(name)) {
        throw new RetrievalError(`Retriever "${name}" is already registered.`);
      }
      retrievers.set(name, retriever);
    },
    getRetriever: name => retrievers.get(name),
    listRetrievers: () => [...retrievers.keys()],
    async retrieve(query, config, retrieverName) {
      if (typeof query !== 'string' || query.trim().length === 0) {
        throw new RetrievalError('Retrieval query must be a non-empty string.');
      }
      validateConfig(config);
      const retriever = retrieverName
        ? retrievers.get(retrieverName)
        : retrievers.values().next().value;
      if (!retriever) {
        throw new RetrievalError(
          retrieverName
            ? `Retriever "${retrieverName}" is not registered.`
            : 'No retriever is registered.',
        );
      }
      const results = await retriever.retrieve(query, config);
      return results
        .filter(
          result =>
            result.score >= config.minScore &&
            (config.filter
              ? Object.entries(config.filter).every(
                  ([key, value]) => result.metadata[key] === value,
                )
              : true),
        )
        .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
        .slice(0, config.topK)
        .map(result => ({ ...result, metadata: { ...result.metadata } }));
    },
  };
}
