import { AITOOLKITError } from '@ai-toolkit/provider';

export type ChainOfThought = {
  readonly step: number;
  readonly reasoning: string;
  readonly conclusion: string;
};

export type ReasoningConfig = {
  readonly modelId: string;
  readonly maxSteps?: number;
  readonly depth?: number;
};

export interface Reasoner {
  reason(prompt: string, config?: ReasoningConfig): Promise<ChainOfThought[]>;
  stream(
    prompt: string,
    config?: ReasoningConfig,
  ): AsyncIterable<ChainOfThought>;
}

export interface ReasoningEngine {
  registerReasoner(modelId: string, reasoner: Reasoner): void;
  getReasoner(modelId: string): Reasoner | undefined;
  listReasoners(): readonly Reasoner[];
  reason(prompt: string, config: ReasoningConfig): Promise<ChainOfThought[]>;
}

export class ReasoningError extends AITOOLKITError {
  constructor(message: string) {
    super({ name: 'AI_ReasoningError', message });
  }
}

export function createReasoningEngine(): ReasoningEngine {
  const reasoners = new Map<string, Reasoner>();

  return {
    registerReasoner(modelId, reasoner) {
      if (!modelId) throw new ReasoningError('modelId must be non-empty.');
      reasoners.set(modelId, reasoner);
    },
    getReasoner: modelId => reasoners.get(modelId),
    listReasoners: () => [...reasoners.values()],
    async reason(prompt, config) {
      const reasoner = reasoners.get(config.modelId);
      if (!reasoner)
        throw new ReasoningError(
          `No reasoner registered for model "${config.modelId}".`,
        );
      return reasoner.reason(prompt, config);
    },
  };
}
