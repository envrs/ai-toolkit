import { AITOOLKITError } from '@ai-toolkit/provider';

export type HarnessProvider = {
  readonly id: string;
  readonly name: string;
  readonly capabilities: readonly string[];
  readonly run?: (input: string) => Promise<string>;
};

export interface Harness {
  registerProvider(provider: HarnessProvider): void;
  getProvider(id: string): HarnessProvider | undefined;
  listProviders(): readonly HarnessProvider[];
  execute(input: string, providerId?: string): Promise<string>;
}

export interface HarnessEngine {
  registerHarness(name: string, harness: Harness): void;
  getHarness(name: string): Harness | undefined;
  execute(input: string, providerId?: string): Promise<string>;
}

export class HarnessError extends AITOOLKITError {
  constructor(message: string) {
    super({ name: 'AI_HarnessError', message });
  }
}

export function createHarness(): Harness {
  const providers = new Map<string, HarnessProvider>();
  return {
    registerProvider(provider) {
      if (!provider.id)
        throw new HarnessError('Provider id must be non-empty.');
      if (providers.has(provider.id)) {
        throw new HarnessError(
          `Provider "${provider.id}" is already registered.`,
        );
      }
      providers.set(provider.id, provider);
    },
    getProvider: id => providers.get(id),
    listProviders: () => [...providers.values()],
    async execute(input, providerId) {
      const provider = providerId
        ? providers.get(providerId)
        : providers.values().next().value;
      if (!provider) {
        throw new HarnessError(
          providerId
            ? `Provider "${providerId}" not found.`
            : 'No provider is registered.',
        );
      }
      if (!provider.run) {
        throw new HarnessError(`Provider "${provider.id}" has no run handler.`);
      }
      return provider.run(input);
    },
  };
}

export function createHarnessEngine(): HarnessEngine {
  const harnesses = new Map<string, Harness>();
  return {
    registerHarness(name, harness) {
      if (!name) throw new HarnessError('Harness name must be non-empty.');
      harnesses.set(name, harness);
    },
    getHarness: name => harnesses.get(name),
    async execute(input, providerId) {
      const harness = providerId
        ? harnesses.get(providerId)
        : harnesses.values().next().value;
      if (!harness) throw new HarnessError('No harness available.');
      return harness.execute(input);
    },
  };
}
