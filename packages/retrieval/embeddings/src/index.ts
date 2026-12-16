import { AITOOLKITError } from '@ai-toolkit/provider';

export type EmbeddingConfig = {
  readonly modelId: string;
  readonly dimensions?: number;
};

export type Embedding = {
  readonly id: string;
  readonly vector: number[];
  readonly text: string;
};

export interface EmbeddingGenerator {
  generate(text: string, config?: EmbeddingConfig): Promise<Embedding>;
  generateBatch(
    texts: string[],
    config?: EmbeddingConfig,
  ): Promise<readonly Embedding[]>;
}

export interface EmbeddingEngine {
  registerGenerator(name: string, generator: EmbeddingGenerator): void;
  getGenerator(name: string): EmbeddingGenerator | undefined;
  listGenerators(): readonly string[];
  generate(
    text: string,
    config?: EmbeddingConfig,
    generatorName?: string,
  ): Promise<Embedding>;
  generateBatch(
    texts: string[],
    config?: EmbeddingConfig,
    generatorName?: string,
  ): Promise<readonly Embedding[]>;
}

export class EmbeddingError extends AITOOLKITError {
  constructor(message: string) {
    super({ name: 'AI_EmbeddingError', message });
  }
}

export function createEmbeddingEngine(
  defaultGenerator?: EmbeddingGenerator,
): EmbeddingEngine {
  const generators = new Map<string, EmbeddingGenerator>();
  if (defaultGenerator) generators.set('default', defaultGenerator);

  const resolve = (name?: string): EmbeddingGenerator => {
    const generator = name
      ? generators.get(name)
      : (generators.get('default') ?? generators.values().next().value);
    if (!generator) {
      throw new EmbeddingError(
        name
          ? `Embedding generator "${name}" is not registered.`
          : 'No embedding generator is registered.',
      );
    }
    return generator;
  };

  return {
    registerGenerator(name, generator) {
      if (!name) throw new EmbeddingError('Generator name must be non-empty.');
      if (generators.has(name)) {
        throw new EmbeddingError(
          `Embedding generator "${name}" is already registered.`,
        );
      }
      generators.set(name, generator);
    },
    getGenerator: name => generators.get(name),
    listGenerators: () => [...generators.keys()],
    async generate(text, config, name) {
      if (typeof text !== 'string') {
        throw new EmbeddingError('Embedding input must be a string.');
      }
      return resolve(name).generate(text, config);
    },
    async generateBatch(texts, config, name) {
      if (!Array.isArray(texts)) {
        throw new EmbeddingError('Embedding batch input must be an array.');
      }
      return resolve(name).generateBatch(texts, config);
    },
  };
}
