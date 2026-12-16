import { AITOOLKITError } from '@ai-toolkit/provider';

export type VectorDatabaseConfig = {
  readonly provider: 'pinecone' | 'weaviate' | 'qdrant' | 'chromadb' | 'memory';
  readonly namespace?: string;
};

export type VectorRecord = {
  readonly id: string;
  readonly vector: number[];
  readonly metadata: Record<string, unknown>;
};

export interface VectorStore {
  insert(record: VectorRecord): Promise<void>;
  search(queryVector: number[], topK: number): Promise<readonly VectorRecord[]>;
  delete(id: string): Promise<void>;
}

export interface VectorDatabase {
  connect(config: VectorDatabaseConfig): Promise<void>;
  getStore(collection: string): VectorStore;
  listCollections(): Promise<readonly string[]>;
}

export class VectorStoreError extends AITOOLKITError {
  constructor(message: string) {
    super({ name: 'AI_VectorStoreError', message });
  }
}

export function cosineSimilarity(
  a: readonly number[],
  b: readonly number[],
): number {
  if (a.length === 0 || a.length !== b.length) {
    throw new VectorStoreError(
      'Vectors must be non-empty and the same length.',
    );
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i]!;
    const y = b[i]!;
    dot += x * y;
    normA += x * x;
    normB += y * y;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function validateRecord(record: VectorRecord): void {
  if (!record.id)
    throw new VectorStoreError('Vector record id must be non-empty.');
  if (!Array.isArray(record.vector) || record.vector.length === 0) {
    throw new VectorStoreError(
      'Vector record vector must be a non-empty array.',
    );
  }
  for (const value of record.vector) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new VectorStoreError('Vector values must be finite numbers.');
    }
  }
}

export function createInMemoryVectorStore(): VectorStore {
  const records = new Map<string, VectorRecord>();

  return {
    async insert(record) {
      validateRecord(record);
      for (const existing of records.values()) {
        if (existing.vector.length !== record.vector.length) {
          throw new VectorStoreError(
            `Vector dimension mismatch: expected ${existing.vector.length}, received ${record.vector.length}.`,
          );
        }
      }
      records.set(record.id, {
        ...record,
        vector: [...record.vector],
        metadata: { ...record.metadata },
      });
    },
    async search(queryVector, topK) {
      if (!Array.isArray(queryVector) || queryVector.length === 0) {
        throw new VectorStoreError('Query vector must be a non-empty array.');
      }
      if (!Number.isInteger(topK) || topK < 1) {
        throw new VectorStoreError('topK must be a positive integer.');
      }
      return [...records.values()]
        .map(record => ({
          record: {
            ...record,
            vector: [...record.vector],
            metadata: { ...record.metadata },
          },
          score: cosineSimilarity(queryVector, record.vector),
        }))
        .sort(
          (a, b) => b.score - a.score || a.record.id.localeCompare(b.record.id),
        )
        .slice(0, topK)
        .map(match => match.record);
    },
    async delete(id) {
      records.delete(id);
    },
  };
}

export function createVectorDatabase(): VectorDatabase {
  const stores = new Map<string, VectorStore>();
  let connected = false;

  return {
    async connect(config) {
      if (!config.provider) {
        throw new VectorStoreError(
          'Vector database provider must be specified.',
        );
      }
      connected = true;
    },
    getStore(collection) {
      if (!connected)
        throw new VectorStoreError('Vector database is not connected.');
      if (!collection)
        throw new VectorStoreError('Collection name must be non-empty.');
      let store = stores.get(collection);
      if (!store) {
        store = createInMemoryVectorStore();
        stores.set(collection, store);
      }
      return store;
    },
    async listCollections() {
      if (!connected)
        throw new VectorStoreError('Vector database is not connected.');
      return [...stores.keys()];
    },
  };
}
