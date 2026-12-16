import { AITOOLKITError } from '@ai-toolkit/provider';

export type SemanticEntry = {
  readonly id: string;
  readonly content: string;
  readonly embedding: number[];
  readonly metadata: Record<string, unknown>;
};

export type SimilarityResult = {
  readonly id: string;
  readonly content: string;
  readonly score: number;
};

export interface SemanticStore {
  insert(entry: SemanticEntry): Promise<void>;
  search(query: string, topK?: number): Promise<readonly SimilarityResult[]>;
  delete(id: string): Promise<void>;
}

export interface SemanticMemory {
  remember(entry: SemanticEntry): Promise<void>;
  recall(query: string, topK?: number): Promise<readonly SimilarityResult[]>;
  forget(id: string): Promise<void>;
}

export type SemanticStoreOptions = {
  /** Converts a text query into an embedding for cosine similarity search. */
  readonly embed?: (text: string) => Promise<number[]> | number[];
  /** Optional metadata embeddings for stored entries are preserved as-is. */
  readonly similarityThreshold?: number;
  /** Fallback lexical overlap weight when no embedder is configured. */
  readonly embedder?: (text: string) => Promise<number[]> | number[];
};

export class SemanticMemoryError extends AITOOLKITError {
  constructor(message: string) {
    super({ name: 'AI_SemanticMemoryError', message });
  }
}

export function cosineSimilarity(
  a: readonly number[],
  b: readonly number[],
): number {
  if (a.length === 0 || a.length !== b.length) {
    throw new SemanticMemoryError(
      'Embeddings must be non-empty and the same length.',
    );
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i]!;
    const y = b[i]!;
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      throw new SemanticMemoryError('Embedding values must be finite numbers.');
    }
    dot += x * y;
    normA += x * x;
    normB += y * y;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function lexicalTokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(token => token.length > 0),
  );
}

function lexicalScore(query: string, content: string): number {
  const queryTokens = lexicalTokens(query);
  if (queryTokens.size === 0) return 0;
  const contentTokens = lexicalTokens(content);
  let overlap = 0;
  for (const token of queryTokens) {
    if (contentTokens.has(token)) overlap += 1;
  }
  return overlap / queryTokens.size;
}

function validateEmbedding(embedding: readonly number[]): void {
  if (!Array.isArray(embedding) || embedding.length === 0) {
    throw new SemanticMemoryError('Embedding must be a non-empty array.');
  }
  for (const value of embedding) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new SemanticMemoryError('Embedding values must be finite numbers.');
    }
  }
}

export function createInMemorySemanticStore(
  options: SemanticStoreOptions = {},
): SemanticStore {
  const entries = new Map<string, SemanticEntry>();
  const embed = options.embed ?? options.embedder;
  const threshold = options.similarityThreshold ?? 0;
  if (!Number.isFinite(threshold) || threshold < -1 || threshold > 1) {
    throw new SemanticMemoryError(
      'similarityThreshold must be between -1 and 1.',
    );
  }

  return {
    async insert(entry) {
      if (!entry.id)
        throw new SemanticMemoryError('Semantic entry id must be non-empty.');
      if (typeof entry.content !== 'string') {
        throw new SemanticMemoryError(
          'Semantic entry content must be a string.',
        );
      }
      validateEmbedding(entry.embedding);
      for (const existing of entries.values()) {
        if (existing.embedding.length !== entry.embedding.length) {
          throw new SemanticMemoryError(
            `Embedding dimension mismatch: expected ${existing.embedding.length}, received ${entry.embedding.length}.`,
          );
        }
      }
      entries.set(entry.id, {
        ...entry,
        embedding: [...entry.embedding],
        metadata: { ...entry.metadata },
      });
    },

    async search(query, topK = 5) {
      if (!Number.isInteger(topK) || topK < 1) {
        throw new SemanticMemoryError('topK must be a positive integer.');
      }
      if (typeof query !== 'string') {
        throw new SemanticMemoryError(
          'Semantic search query must be a string.',
        );
      }
      const queryEmbedding = embed ? await embed(query) : undefined;
      if (queryEmbedding !== undefined) validateEmbedding(queryEmbedding);

      const results: SimilarityResult[] = [];
      for (const entry of entries.values()) {
        const score =
          queryEmbedding !== undefined
            ? cosineSimilarity(queryEmbedding, entry.embedding)
            : lexicalScore(query, entry.content);
        if (score >= threshold) {
          results.push({ id: entry.id, content: entry.content, score });
        }
      }
      return results
        .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
        .slice(0, topK);
    },

    async delete(id) {
      entries.delete(id);
    },
  };
}

export function createSemanticMemory(
  store: SemanticStore = createInMemorySemanticStore(),
): SemanticMemory {
  return {
    remember: entry => store.insert(entry),
    recall: (query, topK) => store.search(query, topK),
    forget: id => store.delete(id),
  };
}
