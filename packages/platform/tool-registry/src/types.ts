import type {
  EvidenceReference,
  PolicyDecision,
} from '@ai-toolkit/platform-contracts';

export const TOOL_REGISTRY_SCHEMA_VERSION = '1.0' as const;

/** A registered tool capability exposed to agents. */
export interface ToolCapability {
  /** Stable capability id, e.g. 'filesystem.read_file'. */
  id: string;
  version: string;
  description: string;
  /** JSON Schema (draft-07 subset) describing accepted input. */
  inputSchema: Record<string, unknown>;
  /** Risk class drives default policy (blueprint §7). */
  risk: 'read' | 'write' | 'execute' | 'network' | 'secret';
  /** Whether this tool may touch paths outside the task workspace. */
  sandboxedOnly: boolean;
  /** Maximum input payload size in bytes before truncation/rejection. */
  maxInputBytes?: number;
}

export interface ToolExecutionContext {
  taskId: string;
  workspaceRoot: string;
  signal: AbortSignal;
}

export interface ToolResult {
  ok: boolean;
  /** Output summary for the agent (truncated). */
  output?: unknown;
  /** Evidence artifacts produced by the invocation (patch, logs). */
  artifacts?: EvidenceReference[];
  error?: { code: string; message: string };
}

export interface ToolHandler {
  (input: unknown, ctx: ToolExecutionContext): Promise<ToolResult>;
}

export interface RegisteredTool {
  capability: ToolCapability;
  handler: ToolHandler;
}

/**
 * Policy broker (blueprint §7 nine-step flow):
 *  1. capability lookup
 *  2. schema validation
 *  3. risk classification
 *  4. principal/role check
 *  5. resource-scope check
 *  6. budget check
 *  7. approval requirement evaluation
 *  8. execution in sandbox
 *  9. result sanitization + audit
 */
export interface PolicyRequest {
  taskId: string;
  invocationId: string;
  capabilityId: string;
  input: unknown;
  /** Path the call intends to touch, if any — used for scope checks. */
  resourcePath?: string;
  /** Estimated cost units for budget checks. */
  estimatedCostUnits?: number;
  /** Whether the principal is the system or a human-approved delegate. */
  principal: 'system' | 'agent' | 'human';
  role?: string;
}

export interface PolicyEngine {
  /** Returns a decision; `allow` includes reason codes for audit. */
  decide(request: PolicyRequest, capability: ToolCapability): PolicyDecision;
}

export interface PolicyDecisionRecord {
  request: PolicyRequest;
  decision: PolicyDecision;
  decidedAt: string;
}
