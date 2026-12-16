import type { RuntimeTarget } from '@ai-toolkit/runtime';

export type ModelCapability =
  | 'chat'
  | 'vision'
  | 'embedding'
  | 'speech'
  | 'audio'
  | 'reasoning'
  | 'image'
  | 'video'
  | 'reranker'
  | 'moderation'
  | 'ocr'
  | 'translation';

export interface ModelPricing {
  readonly input?: number;
  readonly output?: number;
  readonly unit?: 'token' | 'character' | 'second' | 'image' | 'request';
  readonly currency?: string;
}

export interface ModelCapabilityDescriptor {
  readonly id: string;
  readonly provider: string;
  readonly capabilities: readonly ModelCapability[];
  readonly runtimes: readonly RuntimeTarget[];
  readonly streaming: boolean;
  readonly toolCalling?: boolean;
  readonly structuredOutput?: boolean;
  readonly contextWindow?: number;
  readonly pricing?: ModelPricing;
  readonly status?: 'active' | 'deprecated' | 'preview';
}

export interface ModelCatalog {
  get(modelId: string): ModelCapabilityDescriptor | undefined;
  list(filter?: {
    provider?: string;
    capability?: ModelCapability;
    runtime?: RuntimeTarget;
  }): readonly ModelCapabilityDescriptor[];
  register(model: ModelCapabilityDescriptor): void;
}

export function createModelCatalog(
  initial: readonly ModelCapabilityDescriptor[] = [],
): ModelCatalog {
  const models = new Map(initial.map(model => [model.id, model]));

  return {
    get: modelId => models.get(modelId),
    list: filter =>
      [...models.values()].filter(
        model =>
          (!filter?.provider || model.provider === filter.provider) &&
          (!filter?.capability ||
            model.capabilities.includes(filter.capability)) &&
          (!filter?.runtime || model.runtimes.includes(filter.runtime)),
      ),
    register: model => models.set(model.id, model),
  };
}

export type ProviderCapabilityProfile = {
  readonly provider: string;
  readonly capabilities: readonly ModelCapability[];
};

export const DEFAULT_PROVIDER_CAPABILITIES: readonly ProviderCapabilityProfile[] =
  [
    {
      provider: 'amazon-bedrock',
      capabilities: ['chat', 'embedding', 'image', 'reranker'],
    },
    { provider: 'anthropic', capabilities: ['chat'] },
    { provider: 'assemblyai', capabilities: ['speech'] },
    {
      provider: 'azure',
      capabilities: ['chat', 'embedding', 'image', 'speech'],
    },
    { provider: 'baseten', capabilities: ['chat', 'embedding'] },
    { provider: 'black-forest-labs', capabilities: ['image'] },
    { provider: 'bytedance', capabilities: [] },
    { provider: 'cerebras', capabilities: ['chat'] },
    { provider: 'cohere', capabilities: ['chat', 'embedding', 'reranker'] },
    { provider: 'deepgram', capabilities: ['speech'] },
    { provider: 'deepinfra', capabilities: ['chat', 'embedding', 'image'] },
    { provider: 'deepseek', capabilities: ['chat'] },
    { provider: 'elevenlabs', capabilities: ['speech'] },
    { provider: 'fal', capabilities: ['image', 'speech'] },
    { provider: 'fireworks', capabilities: ['chat', 'embedding', 'image'] },
    { provider: 'gladia', capabilities: ['speech'] },
    { provider: 'google', capabilities: ['chat', 'embedding', 'image'] },
    { provider: 'google-vertex', capabilities: ['chat', 'embedding', 'image'] },
    { provider: 'groq', capabilities: ['chat', 'speech'] },
    { provider: 'huggingface', capabilities: ['chat'] },
    { provider: 'hume', capabilities: ['speech'] },
    { provider: 'lmnt', capabilities: ['speech'] },
    { provider: 'luma', capabilities: ['image'] },
    { provider: 'mistral', capabilities: ['chat', 'embedding'] },
    {
      provider: 'openai',
      capabilities: ['chat', 'embedding', 'image', 'speech'],
    },
    {
      provider: 'openai-compatible',
      capabilities: ['chat', 'embedding', 'image'],
    },
    { provider: 'perplexity', capabilities: ['chat'] },
    { provider: 'prodia', capabilities: ['image'] },
    { provider: 'replicate', capabilities: [] },
    { provider: 'revai', capabilities: ['speech'] },
    {
      provider: 'togetherai',
      capabilities: ['chat', 'embedding', 'image', 'reranker'],
    },
    { provider: 'xai', capabilities: ['chat', 'image'] },
  ] as const;

/**
 * Built-in per-model descriptors (curated subset). Fields are conservative:
 * only capabilities/flags that are broadly supported are set.
 */
export const DEFAULT_MODEL_DESCRIPTORS: readonly ModelCapabilityDescriptor[] = [
  // OpenAI
  {
    id: 'openai/gpt-4o',
    provider: 'openai',
    capabilities: ['chat', 'vision'],
    runtimes: ['node', 'edge', 'browser'],
    streaming: true,
    toolCalling: true,
    structuredOutput: true,
    contextWindow: 128000,
    status: 'active',
  },
  {
    id: 'openai/gpt-4o-mini',
    provider: 'openai',
    capabilities: ['chat', 'vision'],
    runtimes: ['node', 'edge', 'browser'],
    streaming: true,
    toolCalling: true,
    structuredOutput: true,
    contextWindow: 128000,
    status: 'active',
  },
  {
    id: 'openai/o1',
    provider: 'openai',
    capabilities: ['chat', 'reasoning'],
    runtimes: ['node', 'edge'],
    streaming: true,
    toolCalling: true,
    structuredOutput: true,
    contextWindow: 200000,
    status: 'active',
  },
  {
    id: 'openai/o3-mini',
    provider: 'openai',
    capabilities: ['chat', 'reasoning'],
    runtimes: ['node', 'edge'],
    streaming: true,
    toolCalling: true,
    structuredOutput: true,
    contextWindow: 200000,
    status: 'active',
  },
  {
    id: 'openai/gpt-4.1',
    provider: 'openai',
    capabilities: ['chat', 'vision'],
    runtimes: ['node', 'edge', 'browser'],
    streaming: true,
    toolCalling: true,
    structuredOutput: true,
    contextWindow: 1047576,
    status: 'active',
  },
  {
    id: 'openai/text-embedding-3-large',
    provider: 'openai',
    capabilities: ['embedding'],
    runtimes: ['node', 'edge', 'browser'],
    streaming: false,
    status: 'active',
  },
  {
    id: 'openai/text-embedding-3-small',
    provider: 'openai',
    capabilities: ['embedding'],
    runtimes: ['node', 'edge', 'browser'],
    streaming: false,
    status: 'active',
  },
  {
    id: 'openai/dall-e-3',
    provider: 'openai',
    capabilities: ['image'],
    runtimes: ['node', 'edge'],
    streaming: false,
    status: 'active',
  },
  {
    id: 'openai/whisper-1',
    provider: 'openai',
    capabilities: ['speech', 'audio'],
    runtimes: ['node', 'edge'],
    streaming: false,
    status: 'active',
  },
  // Anthropic
  {
    id: 'anthropic/claude-sonnet-4-5',
    provider: 'anthropic',
    capabilities: ['chat', 'vision', 'reasoning'],
    runtimes: ['node', 'edge'],
    streaming: true,
    toolCalling: true,
    structuredOutput: true,
    contextWindow: 200000,
    status: 'active',
  },
  {
    id: 'anthropic/claude-3-5-haiku-latest',
    provider: 'anthropic',
    capabilities: ['chat', 'vision'],
    runtimes: ['node', 'edge'],
    streaming: true,
    toolCalling: true,
    structuredOutput: true,
    contextWindow: 200000,
    status: 'active',
  },
  {
    id: 'anthropic/claude-opus-4-1',
    provider: 'anthropic',
    capabilities: ['chat', 'vision', 'reasoning'],
    runtimes: ['node', 'edge'],
    streaming: true,
    toolCalling: true,
    structuredOutput: true,
    contextWindow: 200000,
    status: 'active',
  },
  // Google
  {
    id: 'google/gemini-2.0-flash',
    provider: 'google',
    capabilities: ['chat', 'vision'],
    runtimes: ['node', 'edge'],
    streaming: true,
    toolCalling: true,
    structuredOutput: true,
    contextWindow: 1000000,
    status: 'active',
  },
  {
    id: 'google/gemini-2.5-pro',
    provider: 'google',
    capabilities: ['chat', 'vision', 'reasoning'],
    runtimes: ['node', 'edge'],
    streaming: true,
    toolCalling: true,
    structuredOutput: true,
    contextWindow: 1000000,
    status: 'active',
  },
  {
    id: 'google/gemini-2.5-flash',
    provider: 'google',
    capabilities: ['chat', 'vision', 'reasoning'],
    runtimes: ['node', 'edge'],
    streaming: true,
    toolCalling: true,
    structuredOutput: true,
    contextWindow: 1000000,
    status: 'active',
  },
  {
    id: 'google/text-embedding-004',
    provider: 'google',
    capabilities: ['embedding'],
    runtimes: ['node', 'edge'],
    streaming: false,
    status: 'active',
  },
  // Azure
  {
    id: 'azure/gpt-4o',
    provider: 'azure',
    capabilities: ['chat', 'vision'],
    runtimes: ['node', 'edge'],
    streaming: true,
    toolCalling: true,
    structuredOutput: true,
    contextWindow: 128000,
    status: 'active',
  },
  {
    id: 'azure/gpt-4o-mini',
    provider: 'azure',
    capabilities: ['chat', 'vision'],
    runtimes: ['node', 'edge'],
    streaming: true,
    toolCalling: true,
    structuredOutput: true,
    contextWindow: 128000,
    status: 'active',
  },
  {
    id: 'azure/text-embedding-3-large',
    provider: 'azure',
    capabilities: ['embedding'],
    runtimes: ['node', 'edge'],
    streaming: false,
    status: 'active',
  },
  // Amazon Bedrock
  {
    id: 'amazon-bedrock/anthropic.claude-3-5-sonnet-20241022-v2:0',
    provider: 'amazon-bedrock',
    capabilities: ['chat', 'vision'],
    runtimes: ['node', 'edge'],
    streaming: true,
    toolCalling: true,
    contextWindow: 200000,
    status: 'active',
  },
  {
    id: 'amazon-bedrock/amazon.titan-embed-text-v2:0',
    provider: 'amazon-bedrock',
    capabilities: ['embedding'],
    runtimes: ['node', 'edge'],
    streaming: false,
    status: 'active',
  },
  // Mistral
  {
    id: 'mistral/mistral-large-latest',
    provider: 'mistral',
    capabilities: ['chat'],
    runtimes: ['node', 'edge'],
    streaming: true,
    toolCalling: true,
    structuredOutput: true,
    contextWindow: 128000,
    status: 'active',
  },
  {
    id: 'mistral/mistral-small-latest',
    provider: 'mistral',
    capabilities: ['chat'],
    runtimes: ['node', 'edge'],
    streaming: true,
    toolCalling: true,
    structuredOutput: true,
    contextWindow: 128000,
    status: 'active',
  },
  {
    id: 'mistral/mistral-embed',
    provider: 'mistral',
    capabilities: ['embedding'],
    runtimes: ['node', 'edge'],
    streaming: false,
    status: 'active',
  },
  // Cohere
  {
    id: 'cohere/command-r-plus',
    provider: 'cohere',
    capabilities: ['chat'],
    runtimes: ['node', 'edge'],
    streaming: true,
    toolCalling: true,
    contextWindow: 128000,
    status: 'active',
  },
  {
    id: 'cohere/command-r',
    provider: 'cohere',
    capabilities: ['chat'],
    runtimes: ['node', 'edge'],
    streaming: true,
    toolCalling: true,
    contextWindow: 128000,
    status: 'active',
  },
  {
    id: 'cohere/embed-english-v3.0',
    provider: 'cohere',
    capabilities: ['embedding'],
    runtimes: ['node', 'edge'],
    streaming: false,
    status: 'active',
  },
  {
    id: 'cohere/rerank-v3.5',
    provider: 'cohere',
    capabilities: ['reranker'],
    runtimes: ['node', 'edge'],
    streaming: false,
    status: 'active',
  },
  // xAI
  {
    id: 'xai/grok-2',
    provider: 'xai',
    capabilities: ['chat'],
    runtimes: ['node', 'edge'],
    streaming: true,
    toolCalling: true,
    contextWindow: 128000,
    status: 'active',
  },
  {
    id: 'xai/grok-2-vision',
    provider: 'xai',
    capabilities: ['chat', 'vision'],
    runtimes: ['node', 'edge'],
    streaming: true,
    toolCalling: true,
    contextWindow: 32768,
    status: 'active',
  },
  // DeepSeek
  {
    id: 'deepseek/deepseek-chat',
    provider: 'deepseek',
    capabilities: ['chat'],
    runtimes: ['node', 'edge'],
    streaming: true,
    toolCalling: true,
    contextWindow: 128000,
    status: 'active',
  },
  {
    id: 'deepseek/deepseek-reasoner',
    provider: 'deepseek',
    capabilities: ['chat', 'reasoning'],
    runtimes: ['node', 'edge'],
    streaming: true,
    contextWindow: 128000,
    status: 'active',
  },
  // Groq
  {
    id: 'groq/llama-3.3-70b-versatile',
    provider: 'groq',
    capabilities: ['chat'],
    runtimes: ['node', 'edge'],
    streaming: true,
    toolCalling: true,
    contextWindow: 128000,
    status: 'active',
  },
  {
    id: 'groq/llama-3.1-8b-instant',
    provider: 'groq',
    capabilities: ['chat'],
    runtimes: ['node', 'edge'],
    streaming: true,
    toolCalling: true,
    contextWindow: 131072,
    status: 'active',
  },
  // Perplexity
  {
    id: 'perplexity/sonar-pro',
    provider: 'perplexity',
    capabilities: ['chat'],
    runtimes: ['node', 'edge'],
    streaming: true,
    contextWindow: 200000,
    status: 'active',
  },
  {
    id: 'perplexity/sonar',
    provider: 'perplexity',
    capabilities: ['chat'],
    runtimes: ['node', 'edge'],
    streaming: true,
    contextWindow: 128000,
    status: 'active',
  },
  // Fireworks
  {
    id: 'fireworks/accounts/fireworks/models/llama-v3p3-70b-instruct',
    provider: 'fireworks',
    capabilities: ['chat'],
    runtimes: ['node', 'edge'],
    streaming: true,
    toolCalling: true,
    contextWindow: 131072,
    status: 'active',
  },
  // Together
  {
    id: 'togetherai/meta-llama/Meta-Llama-3.3-70B-Instruct-Turbo',
    provider: 'togetherai',
    capabilities: ['chat'],
    runtimes: ['node', 'edge'],
    streaming: true,
    toolCalling: true,
    contextWindow: 131072,
    status: 'active',
  },
  // Cerebras
  {
    id: 'cerebras/llama3.3-70b',
    provider: 'cerebras',
    capabilities: ['chat'],
    runtimes: ['node', 'edge'],
    streaming: true,
    toolCalling: true,
    contextWindow: 128000,
    status: 'active',
  },
] as const;

export function registerModelDescriptors(
  catalog: ModelCatalog,
  descriptors: readonly ModelCapabilityDescriptor[],
): ModelCatalog {
  for (const descriptor of descriptors) catalog.register(descriptor);
  return catalog;
}

export function createDefaultModelCatalog(): ModelCatalog {
  return createModelCatalog(DEFAULT_MODEL_DESCRIPTORS);
}

export function getProviderCapabilities(
  provider: string,
): readonly ModelCapability[] | undefined {
  return DEFAULT_PROVIDER_CAPABILITIES.find(
    profile => profile.provider === provider,
  )?.capabilities;
}

export function supportsCapability(
  catalog: ModelCatalog,
  modelId: string,
  capability: ModelCapability,
): boolean {
  const model = catalog.get(modelId);
  return model?.capabilities.includes(capability) ?? false;
}

export function listModelsForProvider(
  catalog: ModelCatalog,
  provider: string,
): readonly ModelCapabilityDescriptor[] {
  return catalog.list({ provider });
}
