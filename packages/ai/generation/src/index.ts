import { AITOOLKITError } from '@ai-toolkit/provider';

export type GenerationConfig = {
  readonly modelId: string;
  readonly prompt: string;
  readonly maxTokens?: number;
  readonly temperature?: number;
  readonly topP?: number;
  readonly stopSequences?: readonly string[];
  readonly frequencyPenalty?: number;
  readonly presencePenalty?: number;
};

export type GenerationResult = {
  readonly text: string;
  readonly modelId: string;
  readonly usage: {
    readonly promptTokens: number;
    readonly completionTokens: number;
  };
};

export interface TextGenerator {
  generate(config: GenerationConfig): Promise<GenerationResult>;
  stream(config: GenerationConfig): AsyncIterable<GenerationResult>;
}

export interface GenerationEngine {
  registerGenerator(modelId: string, generator: TextGenerator): void;
  getGenerator(modelId: string): TextGenerator | undefined;
  listGenerators(): readonly TextGenerator[];
  generate(config: GenerationConfig): Promise<GenerationResult>;
}

export class GenerationError extends AITOOLKITError {
  constructor(message: string) {
    super({ name: 'AI_GenerationError', message });
  }
}

export function createGenerationEngine(): GenerationEngine {
  const generators = new Map<string, TextGenerator>();

  return {
    registerGenerator(modelId, generator) {
      if (!modelId) throw new GenerationError('modelId must be non-empty.');
      generators.set(modelId, generator);
    },
    getGenerator: modelId => generators.get(modelId),
    listGenerators: () => [...generators.values()],
    async generate(config) {
      const generator = generators.get(config.modelId);
      if (!generator) {
        throw new GenerationError(
          `No generator registered for model "${config.modelId}".`,
        );
      }
      return generator.generate(config);
    },
  };
}
