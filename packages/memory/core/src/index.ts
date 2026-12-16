import { AITOOLKITError } from '@ai-toolkit/provider';

export type MemoryEntry = {
  readonly id: string;
  readonly content: string;
  readonly type: 'short-term' | 'long-term' | 'semantic' | 'episodic';
  readonly metadata: Record<string, unknown>;
  readonly createdAt: number;
  readonly updatedAt: number;
};

export interface MemoryStore {
  get(id: string): MemoryEntry | undefined;
  set(entry: MemoryEntry): void;
  delete(id: string): void;
  list(filter?: { type?: string }): readonly MemoryEntry[];
}

export interface MemoryManager {
  store(entry: MemoryEntry): void;
  retrieve(id: string): MemoryEntry | undefined;
  delete(id: string): void;
  search(query: string): readonly MemoryEntry[];
  list(): readonly MemoryEntry[];
}

export class MemoryError extends AITOOLKITError {
  constructor(message: string) {
    super({ name: 'AI_MemoryError', message });
  }
}

function cloneEntry(entry: MemoryEntry): MemoryEntry {
  return {
    ...entry,
    metadata: { ...entry.metadata },
  };
}

function normalizeEntry(entry: MemoryEntry): MemoryEntry {
  if (!entry.id) throw new MemoryError('Memory entry id must be non-empty.');
  if (typeof entry.content !== 'string') {
    throw new MemoryError('Memory entry content must be a string.');
  }
  const createdAt =
    typeof entry.createdAt === 'number' && Number.isFinite(entry.createdAt)
      ? entry.createdAt
      : Date.now();
  const updatedAt =
    typeof entry.updatedAt === 'number' && Number.isFinite(entry.updatedAt)
      ? entry.updatedAt
      : createdAt;
  return cloneEntry({ ...entry, createdAt, updatedAt });
}

export function createMemoryStore(): MemoryStore {
  const store = new Map<string, MemoryEntry>();

  return {
    get: id => {
      const entry = store.get(id);
      return entry ? cloneEntry(entry) : undefined;
    },
    set: entry => {
      store.set(entry.id, normalizeEntry(entry));
    },
    delete: id => {
      store.delete(id);
    },
    list: filter => {
      const entries = [...store.values()].map(cloneEntry);
      return filter?.type
        ? entries.filter(entry => entry.type === filter.type)
        : entries;
    },
  };
}

export function createMemoryManager(
  store: MemoryStore = createMemoryStore(),
): MemoryManager {
  let counter = 0;

  return {
    store(entry) {
      const id = entry.id || `mem_${++counter}`;
      store.set({ ...entry, id });
    },
    retrieve: id => store.get(id),
    delete: id => {
      store.delete(id);
    },
    search(query) {
      const trimmed = query.trim();
      if (!trimmed) return [];
      const terms = trimmed.toLowerCase().split(/\s+/).filter(Boolean);
      return store
        .list()
        .map(entry => {
          const content = entry.content.toLowerCase();
          const metadata = JSON.stringify(entry.metadata).toLowerCase();
          let score = 0;
          for (const term of terms) {
            const contentMatches = content.split(term).length - 1;
            const metadataMatches = metadata.split(term).length - 1;
            if (contentMatches === 0 && metadataMatches === 0) return undefined;
            score += contentMatches * 2 + metadataMatches;
          }
          return { entry, score };
        })
        .filter(
          (match): match is { entry: MemoryEntry; score: number } =>
            match !== undefined,
        )
        .sort(
          (a, b) =>
            b.score - a.score ||
            b.entry.updatedAt - a.entry.updatedAt ||
            a.entry.id.localeCompare(b.entry.id),
        )
        .map(match => match.entry);
    },
    list: () => store.list(),
  };
}
