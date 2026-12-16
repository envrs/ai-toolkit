import { AITOOLKITError } from '@ai-toolkit/provider';

export type AuthProvider = {
  readonly id: string;
  readonly type: string;
  readonly authenticate: () => Promise<boolean>;
};

export interface AuthManager {
  registerProvider(provider: AuthProvider): void;
  authenticate(providerId: string): Promise<boolean>;
  listProviders(): readonly AuthProvider[];
}

export interface AuthEngine {
  registerManager(name: string, manager: AuthManager): void;
  getManager(name: string): AuthManager | undefined;
  authenticate(providerId: string): Promise<boolean>;
}

function authError(code: string, message: string): AITOOLKITError {
  return new AITOOLKITError({
    name: `AI_Auth${code}Error`,
    message,
  });
}

export function createAuthManager(): AuthManager {
  const providers = new Map<string, AuthProvider>();

  return {
    registerProvider(provider) {
      if (!provider.id) {
        throw authError('Provider', 'Auth provider id must be non-empty.');
      }
      if (providers.has(provider.id)) {
        throw authError(
          'Provider',
          `Auth provider "${provider.id}" is already registered.`,
        );
      }
      providers.set(provider.id, provider);
    },

    async authenticate(providerId) {
      const provider = providers.get(providerId);
      if (!provider) return false;
      try {
        return (await provider.authenticate()) === true;
      } catch {
        return false;
      }
    },

    listProviders: () => [...providers.values()],
  };
}

export function createAuthEngine(): AuthEngine {
  const managers = new Map<string, AuthManager>();

  return {
    registerManager(name, manager) {
      if (!name) {
        throw authError('Manager', 'Auth manager name must be non-empty.');
      }
      managers.set(name, manager);
    },

    getManager: name => managers.get(name),

    async authenticate(providerId) {
      for (const manager of managers.values()) {
        const owned = manager
          .listProviders()
          .some(provider => provider.id === providerId);
        if (owned) return manager.authenticate(providerId);
      }
      return false;
    },
  };
}

export type { ApiKeyRecord, KeyContext, KeyStore } from './api-keys';
export {
  createApiKey,
  ExpiredKeyError,
  hashApiKey,
  InMemoryKeyStore,
  InvalidKeyError,
  RevokedKeyError,
  validateKey,
} from './api-keys';
