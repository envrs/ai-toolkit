import { AITOOLKITError } from '@ai-toolkit/provider';

export type StorageType = 'postgresql' | 'redis' | 'memory' | 's3' | 'dynamodb';

export interface StorageConfig {
  readonly type: StorageType;
  readonly connectionString?: string;
  readonly options?: Record<string, unknown>;
}

export interface StorageAdapter {
  readonly type: StorageType;
  initialize(): Promise<void>;
  save(key: string, value: Uint8Array): Promise<void>;
  load(key: string): Promise<Uint8Array | undefined>;
  delete(key: string): Promise<void>;
  list(prefix?: string): Promise<readonly string[]>;
  close(): Promise<void>;
}

export interface StorageManager {
  createAdapter(config: StorageConfig): Promise<StorageAdapter>;
  getAdapter(type: StorageType): StorageAdapter | undefined;
  listAdapters(): readonly StorageAdapter[];
}

export type StorageFactory = (
  config: StorageConfig,
) => Promise<StorageAdapter> | StorageAdapter;

export type StorageManagerOptions = {
  /** Custom adapters for external stores (Postgres, Redis, S3, DynamoDB). */
  readonly factories?: Partial<Record<StorageType, StorageFactory>>;
};

export class StorageError extends AITOOLKITError {
  constructor(message: string) {
    super({ name: 'AI_StorageError', message });
  }
}

export function createMemoryStorageAdapter(): StorageAdapter {
  const entries = new Map<string, Uint8Array>();
  let initialized = false;
  let closed = false;

  const assertReady = (): void => {
    if (!initialized)
      throw new StorageError('Storage adapter is not initialized.');
    if (closed) throw new StorageError('Storage adapter is closed.');
  };
  const assertKey = (key: string): void => {
    if (typeof key !== 'string' || key.length === 0) {
      throw new StorageError('Storage key must be a non-empty string.');
    }
  };

  return {
    type: 'memory',
    async initialize() {
      if (closed) throw new StorageError('Storage adapter is closed.');
      initialized = true;
    },
    async save(key, value) {
      assertReady();
      assertKey(key);
      if (!(value instanceof Uint8Array)) {
        throw new StorageError('Storage value must be a Uint8Array.');
      }
      entries.set(key, new Uint8Array(value));
    },
    async load(key) {
      assertReady();
      assertKey(key);
      const value = entries.get(key);
      return value ? new Uint8Array(value) : undefined;
    },
    async delete(key) {
      assertReady();
      assertKey(key);
      entries.delete(key);
    },
    async list(prefix = '') {
      assertReady();
      return [...entries.keys()].filter(key => key.startsWith(prefix)).sort();
    },
    async close() {
      initialized = false;
      closed = true;
      entries.clear();
    },
  };
}

export function createStorageManager(
  options: StorageManagerOptions = {},
): StorageManager {
  const adapters = new Map<StorageType, StorageAdapter>();
  const factories: Partial<Record<StorageType, StorageFactory>> = {
    memory: () => createMemoryStorageAdapter(),
    ...options.factories,
  };

  return {
    async createAdapter(config) {
      const factory = factories[config.type];
      if (!factory) {
        throw new StorageError(
          `No storage adapter factory registered for "${config.type}".`,
        );
      }
      const adapter = await factory(config);
      if (!adapter || adapter.type !== config.type) {
        throw new StorageError(
          `Storage adapter factory for "${config.type}" returned an invalid adapter.`,
        );
      }
      await adapter.initialize();
      adapters.set(config.type, adapter);
      return adapter;
    },
    getAdapter: type => adapters.get(type),
    listAdapters: () => [...adapters.values()],
  };
}
