import type { EvidenceReference } from '@ai-toolkit/platform-contracts';

export const MODEL_ADAPTER_SCHEMA_VERSION = '1.0' as const;

export interface ModelMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  /** For role 'tool': the invocation this message answers. */
  toolCallId?: string;
  /** For role 'tool': the capability that produced the result. */
  capabilityId?: string;
  /** For role 'assistant': tool calls the model requested. */
  toolCalls?: ModelToolCall[];
}

export interface ModelToolCall {
  id: string;
  capabilityId: string;
  input: unknown;
}

/** Tool definition exposed to the model for one turn. */
export interface ModelToolSpec {
  capabilityId: string;
  description: string;
  /** JSON Schema describing accepted input. */
  inputSchema: Record<string, unknown>;
}

export interface ModelRequest {
  modelRef: string;
  messages: ModelMessage[];
  /** Capabilities the model may invoke this turn. */
  allowedCapabilities?: string[];
  /** Full tool definitions for allowedCapabilities (name + schema). */
  tools?: ModelToolSpec[];
  maxTokens?: number;
  temperature?: number;
  /** Hard deadline; adapters must honor cancellation. */
  deadlineAt?: string;
  traceparent?: string;
}

export interface ModelUsage {
  inputTokens?: number;
  outputTokens?: number;
  costMicros?: number;
}

export interface ModelResponse {
  /** Assistant text, if any. */
  text?: string;
  /** Tool calls requested by the model. */
  toolCalls?: ModelToolCall[];
  finishReason: 'stop' | 'tool_calls' | 'length' | 'error' | 'cancelled';
  usage?: ModelUsage;
  /** Reference to the raw provider response artifact, when captured. */
  rawArtifact?: EvidenceReference;
}

/**
 * Platform-owned model port (ADR-0003). Provider SDK types never cross this
 * boundary — adapters normalize everything into ModelRequest/ModelResponse.
 */
export interface ModelPort {
  readonly modelRef: string;
  generate(request: ModelRequest, signal: AbortSignal): Promise<ModelResponse>;
}
