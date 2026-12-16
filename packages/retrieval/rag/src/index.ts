import { AITOOLKITError } from '@ai-toolkit/provider';

export type RAGContext = {
  readonly query: string;
  readonly retrievedDocs: readonly string[];
  readonly generatedAnswer: string;
  readonly sources: readonly string[];
};

export interface RAGPipeline {
  retrieve(query: string): Promise<readonly string[]>;
  synthesize(query: string, docs: readonly string[]): Promise<string>;
  run(query: string): Promise<RAGContext>;
}

export interface RAGEngine {
  registerPipeline(name: string, pipeline: RAGPipeline): void;
  getPipeline(name: string): RAGPipeline | undefined;
  run(query: string, pipelineName?: string): Promise<RAGContext>;
}

export type RAGPipelineOptions = {
  readonly retrieve: (query: string) => Promise<readonly string[]>;
  readonly synthesize?: (
    query: string,
    docs: readonly string[],
  ) => Promise<string>;
};

export class RAGError extends AITOOLKITError {
  constructor(message: string) {
    super({ name: 'AI_RAGError', message });
  }
}

export function createRAGPipeline(options: RAGPipelineOptions): RAGPipeline {
  return {
    retrieve: options.retrieve,
    async synthesize(query, docs) {
      if (options.synthesize) return options.synthesize(query, docs);
      if (docs.length === 0) return `No relevant context found for "${query}".`;
      return `Answer for "${query}" based on ${docs.length} source(s):\n${docs.join('\n')}`;
    },
    async run(query) {
      if (typeof query !== 'string' || query.trim().length === 0) {
        throw new RAGError('RAG query must be a non-empty string.');
      }
      const retrievedDocs = [...(await this.retrieve(query))];
      const generatedAnswer = await this.synthesize(query, retrievedDocs);
      return {
        query,
        retrievedDocs,
        generatedAnswer,
        sources: retrievedDocs.map((_, index) => `source:${index + 1}`),
      };
    },
  };
}

export function createRAGEngine(defaultPipeline?: RAGPipeline): RAGEngine {
  const pipelines = new Map<string, RAGPipeline>();
  if (defaultPipeline) pipelines.set('default', defaultPipeline);

  return {
    registerPipeline(name, pipeline) {
      if (!name) throw new RAGError('Pipeline name must be non-empty.');
      if (pipelines.has(name)) {
        throw new RAGError(`RAG pipeline "${name}" is already registered.`);
      }
      pipelines.set(name, pipeline);
    },
    getPipeline: name => pipelines.get(name),
    async run(query, name) {
      const pipeline = name
        ? pipelines.get(name)
        : (pipelines.get('default') ?? pipelines.values().next().value);
      if (!pipeline) {
        throw new RAGError(
          name
            ? `RAG pipeline "${name}" is not registered.`
            : 'No RAG pipeline is registered.',
        );
      }
      return pipeline.run(query);
    },
  };
}
