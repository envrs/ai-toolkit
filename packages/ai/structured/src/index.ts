import { AITOOLKITError, type StandardSchema } from '@ai-toolkit/provider';

export type StructuredOutputConfig = {
  readonly schema: StandardSchema;
  readonly modelId: string;
  readonly prompt: string;
  readonly retryCount?: number;
};

export type StructuredResult<T> = {
  readonly data: T;
  readonly modelId: string;
  readonly usage: {
    readonly promptTokens: number;
    readonly completionTokens: number;
  };
};

export interface StructuredGenerator {
  generate<T>(config: StructuredOutputConfig): Promise<StructuredResult<T>>;
  stream<T>(config: StructuredOutputConfig): AsyncIterable<StructuredResult<T>>;
}

export interface StructuredEngine {
  registerGenerator<_T>(modelId: string, generator: StructuredGenerator): void;
  getGenerator<_T>(modelId: string): StructuredGenerator | undefined;
  listGenerators(): readonly StructuredGenerator[];
  generate<T>(config: StructuredOutputConfig): Promise<StructuredResult<T>>;
}

export class StructuredError extends AITOOLKITError {
  constructor(message: string) {
    super({ name: 'AI_StructuredError', message });
  }
}

export function createStructuredEngine(): StructuredEngine {
  const generators = new Map<string, StructuredGenerator>();

  return {
    registerGenerator(modelId, generator) {
      if (!modelId) throw new StructuredError('modelId must be non-empty.');
      generators.set(modelId, generator);
    },
    getGenerator: modelId => generators.get(modelId),
    listGenerators: () => [...generators.values()],
    async generate<T>(config: StructuredOutputConfig) {
      const generator = generators.get(config.modelId);
      if (!generator)
        throw new StructuredError(
          `No structured generator registered for model "${config.modelId}".`,
        );
      return generator.generate<T>(config);
    },
  };
}
