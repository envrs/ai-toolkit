import { AITOOLKITError } from '@ai-toolkit/provider';

export type PersistentMemory = {
  readonly id: string;
  readonly content: string;
  readonly embeddings?: number[];
  readonly metadata: Record<string, unknown>;
  readonly createdAt: number;
  readonly updatedAt: number;
  readonly accessCount: number;
};

export type StorageAdapter = {
  save(entry: PersistentMemory): Promise<void>;
  load(id: string): Promise<PersistentMemory | undefined>;
  delete(id: string): Promise<void>;
  list(): Promise<readonly PersistentMemory[]>;
};

export interface LongTermMemory {
  store(memory: PersistentMemory): Promise<void>;
  retrieve(id: string): Promise<PersistentMemory | undefined>;
  forget(id: string): Promise<void>;
  list(): Promise<readonly PersistentMemory[]>;
}

export type LongTermMemoryOptions = {
  /** Default time-to-live in milliseconds for stored memories. */
  readonly ttlMs?: number;
};

export class LongTermMemoryError extends AITOOLKITError {
  constructor(message: string) {
    super({ name: 'AI_LongTermMemoryError', message });
  }
}

function clone(memory: PersistentMemory): PersistentMemory {
  return {
    ...memory,
    metadata: { ...memory.metadata },
    ...(memory.embeddings ? { embeddings: [...memory.embeddings] } : {}),
  };
}

function validate(memory: PersistentMemory): void {
  if (!memory.id) {
    throw new LongTermMemoryError('Persistent memory id must be non-empty.');
  }
  if (typeof memory.content !== 'string') {
    throw new LongTermMemoryError(
      'Persistent memory content must be a string.',
    );
  }
  if (
    !Number.isFinite(memory.createdAt) ||
    !Number.isFinite(memory.updatedAt)
  ) {
    throw new LongTermMemoryError('Memory timestamps must be finite numbers.');
  }
  if (!Number.isInteger(memory.accessCount) || memory.accessCount < 0) {
    throw new LongTermMemoryError(
      'Memory accessCount must be a non-negative integer.',
    );
  }
}

export function createInMemoryStorageAdapter(): StorageAdapter {
  const entries = new Map<string, PersistentMemory>();

  return {
    async save(memory) {
      validate(memory);
      entries.set(memory.id, clone(memory));
    },
    async load(id) {
      const memory = entries.get(id);
      return memory ? clone(memory) : undefined;
    },
    async delete(id) {
      entries.delete(id);
    },
    async list() {
      return [...entries.values()].map(clone);
    },
  };
}

export function createLongTermMemory(
  storage: StorageAdapter = createInMemoryStorageAdapter(),
  options: LongTermMemoryOptions = {},
): LongTermMemory {
  const ttlMs = options.ttlMs ?? (options as { ttl?: number }).ttl;
  if (ttlMs !== undefined && (!Number.isFinite(ttlMs) || ttlMs <= 0)) {
    throw new LongTermMemoryError('ttlMs must be a positive number.');
  }

  const expiry = (memory: PersistentMemory): number | undefined => {
    const explicit = memory.metadata.expiresAt;
    if (typeof explicit === 'number' && Number.isFinite(explicit)) {
      return explicit;
    }
    if (ttlMs !== undefined) return memory.createdAt + ttlMs;
    return undefined;
  };

  const isExpired = (memory: PersistentMemory, now = Date.now()): boolean => {
    const expiresAt = expiry(memory);
    return expiresAt !== undefined && expiresAt <= now;
  };

  const pruneExpired = async (now = Date.now()): Promise<void> => {
    const entries = await storage.list();
    for (const memory of entries) {
      if (isExpired(memory, now)) await storage.delete(memory.id);
    }
  };

  return {
    async store(memory) {
      validate(memory);
      await storage.save(clone(memory));
    },
    async retrieve(id) {
      const memory = await storage.load(id);
      if (!memory) return undefined;
      if (isExpired(memory)) {
        await storage.delete(id);
        return undefined;
      }
      const accessed = clone({
        ...memory,
        accessCount: memory.accessCount + 1,
      });
      await storage.save(accessed);
      return clone(accessed);
    },
    forget: id => storage.delete(id),
    async list() {
      const entries = await storage.list();
      const now = Date.now();
      const active: PersistentMemory[] = [];
      for (const memory of entries) {
        if (isExpired(memory, now)) await storage.delete(memory.id);
        else active.push(clone(memory));
      }
      return active;
    },
  };
}
