import { AITOOLKITError } from '@ai-toolkit/provider';

export type Secret = {
  readonly id: string;
  readonly key: string;
  readonly encrypted: boolean;
  readonly rotated: boolean;
};

export interface SecretsManager {
  store(secret: Secret): Promise<void>;
  retrieve(id: string): Promise<Secret | undefined>;
  rotate(id: string): Promise<void>;
}

export interface SecretsEngine {
  registerManager(name: string, manager: SecretsManager): void;
  getManager(name: string): SecretsManager | undefined;
  store(secret: Secret): Promise<void>;
}

export type SecretsManagerOptions = {
  /** Optional transport encryption hook applied to stored keys. */
  readonly encrypt?: (key: string) => string;
  readonly decrypt?: (key: string) => string;
  /** Key generator used on rotation. */
  readonly generateKey?: (id: string, generation: number) => string;
};

export interface ManagedSecretsManager extends SecretsManager {
  list(): Promise<readonly Secret[]>;
  remove(id: string): Promise<boolean>;
}

function secretError(message: string): AITOOLKITError {
  return new AITOOLKITError({ name: 'AI_SecretsError', message });
}

export function createSecretsManager(
  options: SecretsManagerOptions = {},
): ManagedSecretsManager {
  const records = new Map<string, { secret: Secret; generation: number }>();

  return {
    async store(secret) {
      if (!secret.id) throw secretError('Secret id must be non-empty.');
      if (!secret.key) throw secretError('Secret key must be non-empty.');
      const key = options.encrypt ? options.encrypt(secret.key) : secret.key;
      records.set(secret.id, {
        secret: {
          ...secret,
          key,
          encrypted: options.encrypt ? true : secret.encrypted,
        },
        generation: 0,
      });
    },

    async retrieve(id) {
      const record = records.get(id);
      if (!record) return undefined;
      const { secret } = record;
      const key =
        options.decrypt && options.encrypt
          ? options.decrypt(secret.key)
          : secret.key;
      return { ...secret, key };
    },

    async rotate(id) {
      const record = records.get(id);
      if (!record) throw secretError(`Secret "${id}" not found.`);
      const generation = record.generation + 1;
      const nextKey =
        options.generateKey?.(id, generation) ??
        `${record.secret.key}_rot${generation}`;
      const key = options.encrypt ? options.encrypt(nextKey) : nextKey;
      records.set(id, {
        secret: { ...record.secret, key, rotated: true },
        generation,
      });
    },

    async list() {
      return Promise.all(
        [...records.values()].map(async record => ({
          ...record.secret,
          key:
            options.decrypt && options.encrypt
              ? options.decrypt(record.secret.key)
              : record.secret.key,
        })),
      );
    },

    async remove(id) {
      return records.delete(id);
    },
  };
}

export function createSecretsEngine(): SecretsEngine {
  const fallback = createSecretsManager();
  const managers = new Map<string, SecretsManager>();

  return {
    registerManager(name, manager) {
      if (!name) throw secretError('Secrets manager name must be non-empty.');
      managers.set(name, manager);
    },
    getManager: name => managers.get(name),
    async store(secret) {
      const target = managers.values().next().value ?? fallback;
      await target.store(secret);
    },
  };
}
