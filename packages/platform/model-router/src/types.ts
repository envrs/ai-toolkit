export const MODEL_DESCRIPTOR_SCHEMA_VERSION = '1.0' as const;

/** Provider-neutral model capability declaration (ADR-0003). */
export interface ModelDescriptor {
  /** Stable model reference, e.g. 'openai:gpt-4o', 'local:qwen-coder'. */
  modelRef: string;
  provider: string;
  /** Providers permitted to see project data (privacy allowlist). */
  dataResidency?: string[];
  capabilities: {
    text: boolean;
    tools: boolean;
    vision: boolean;
    structuredOutput: boolean;
    streaming: boolean;
  };
  limits: {
    contextWindowTokens?: number;
    maxOutputTokens?: number;
  };
  cost: {
    /** USD micros per 1M input tokens. */
    inputMicrosPerMToken?: number;
    outputMicrosPerMToken?: number;
  };
  /** Latency class for scheduling hints. */
  latencyClass?: 'realtime' | 'interactive' | 'batch';
  /** Quality tier for the task categories this model is evaluated on. */
  qualityTier?: number;
  healthy?: boolean;
  /** Remaining quota units; undefined = untracked. */
  quotaRemaining?: number;
}

export interface RouteRequest {
  /** Required capabilities, e.g. ['tools','text']. */
  requiredCapabilities?: string[];
  /** Minimum context window needed in tokens. */
  minContextTokens?: number;
  /** Project-approved providers; undefined = no restriction. */
  allowedProviders?: string[];
  /** Maximum acceptable cost per call in USD micros. */
  maxCostMicros?: number;
  preferredLatency?: ModelDescriptor['latencyClass'];
  /** Minimum quality tier. */
  minQualityTier?: number;
}

export interface RouteDecision {
  modelRef: string;
  provider: string;
  /** Why this model was selected — auditable routing evidence. */
  reasons: string[];
  score: number;
}

export class NoEligibleModelError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NoEligibleModelError';
  }
}
