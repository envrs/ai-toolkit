import { AITOOLKITError } from '@ai-toolkit/provider';

export type Document = {
  readonly id: string;
  readonly content: string;
  readonly metadata: Record<string, unknown>;
  readonly indexed: boolean;
};

export interface Indexer {
  index(documents: readonly Document[]): Promise<void>;
  remove(id: string): Promise<void>;
  search(query: string): Promise<readonly Document[]>;
}

export interface IndexingEngine {
  registerIndexer(name: string, indexer: Indexer): void;
  getIndexer(name: string): Indexer | undefined;
  index(documents: readonly Document[], indexerName?: string): Promise<void>;
  search(query: string, indexerName?: string): Promise<readonly Document[]>;
  remove(id: string, indexerName?: string): Promise<void>;
}

export class IndexingError extends AITOOLKITError {
  constructor(message: string) {
    super({ name: 'AI_IndexingError', message });
  }
}

function normalizeDoc(doc: Document): Document {
  if (!doc.id) throw new IndexingError('Document id must be non-empty.');
  if (typeof doc.content !== 'string') {
    throw new IndexingError('Document content must be a string.');
  }
  return { ...doc, metadata: { ...doc.metadata } };
}

export function createInMemoryIndexer(): Indexer {
  const docs = new Map<string, Document>();

  return {
    async index(documents) {
      for (const document of documents) {
        const normalized = normalizeDoc(document);
        docs.set(normalized.id, { ...normalized, indexed: true });
      }
    },
    async remove(id) {
      docs.delete(id);
    },
    async search(query) {
      const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
      if (terms.length === 0) return [];
      return [...docs.values()]
        .filter(doc => {
          const haystack =
            `${doc.content} ${JSON.stringify(doc.metadata)}`.toLowerCase();
          return terms.every(term => haystack.includes(term));
        })
        .map(doc => ({ ...doc, metadata: { ...doc.metadata } }));
    },
  };
}

export function createIndexingEngine(defaultIndexer?: Indexer): IndexingEngine {
  const indexers = new Map<string, Indexer>();
  const fallback = defaultIndexer ?? createInMemoryIndexer();
  indexers.set('default', fallback);

  const resolve = (name?: string): Indexer => {
    const indexer = name
      ? indexers.get(name)
      : (indexers.get('default') ?? indexers.values().next().value);
    if (!indexer) {
      throw new IndexingError(
        name
          ? `Indexer "${name}" is not registered.`
          : 'No indexer is registered.',
      );
    }
    return indexer;
  };

  return {
    registerIndexer(name, indexer) {
      if (!name) throw new IndexingError('Indexer name must be non-empty.');
      indexers.set(name, indexer);
    },
    getIndexer: name => indexers.get(name),
    index: (documents, name) => resolve(name).index(documents),
    search: (query, name) => resolve(name).search(query),
    remove: (id, name) => resolve(name).remove(id),
  };
}
