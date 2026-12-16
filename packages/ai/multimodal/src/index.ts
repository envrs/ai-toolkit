import { AITOOLKITError } from '@ai-toolkit/provider';

export type MultimodalInput = {
  readonly text?: string;
  readonly image?: Uint8Array;
  readonly audio?: Uint8Array;
  readonly video?: Uint8Array;
};

export type MultimodalOutput = {
  readonly text: string;
  readonly confidence: number;
  readonly modalities: readonly string[];
};

export interface MultimodalProcessor {
  readonly mediaType: string;
  process(input: MultimodalInput): Promise<MultimodalOutput>;
  processStream(input: MultimodalInput): AsyncIterable<MultimodalOutput>;
}

export interface MultimodalRuntime {
  registerProcessor(processor: MultimodalProcessor): void;
  getProcessor(mediaType: string): MultimodalProcessor | undefined;
  listProcessors(): readonly MultimodalProcessor[];
  process(mediaType: string, input: MultimodalInput): Promise<MultimodalOutput>;
}

export class MultimodalError extends AITOOLKITError {
  constructor(message: string) {
    super({ name: 'AI_MultimodalError', message });
  }
}

export function createMultimodalRuntime(): MultimodalRuntime {
  const processors = new Map<string, MultimodalProcessor>();

  return {
    registerProcessor(processor) {
      if (!processor.mediaType)
        throw new MultimodalError('Processor mediaType must be non-empty.');
      processors.set(processor.mediaType, processor);
    },
    getProcessor: mediaType => processors.get(mediaType),
    listProcessors: () => [...processors.values()],
    async process(mediaType, input) {
      const processor = processors.get(mediaType);
      if (!processor)
        throw new MultimodalError(
          `No processor registered for "${mediaType}".`,
        );
      return processor.process(input);
    },
  };
}
