import type { ModelMessage } from '@ai-toolkit/provider-utils';

export type { Tool } from '@ai-toolkit/provider-utils';

/**
 * Canonical tool set shape consumed by `ToolLoopAgent`, `generateText`, and
 * `streamText` (tools keyed by the name the model calls).
 */
export type ToolSet = Record<string, import('@ai-toolkit/provider-utils').Tool>;

/** Decision returned by a {@link ToolPermissionChecker}. */
export type ToolPermissionDecision = {
  readonly allowed: boolean;
  readonly reason?: string;
};

/**
 * Port implemented by permission policies. `@ai-toolkit/tools-permissions`
 * ships the built-in policy; execution only depends on this interface.
 */
export interface ToolPermissionChecker {
  check(
    toolName: string,
    args: Record<string, unknown>,
  ): ToolPermissionDecision | PromiseLike<ToolPermissionDecision>;
}

/** Request handed to a {@link ToolApprovalGate} before a gated tool runs. */
export type ToolApprovalRequest = {
  readonly toolName: string;
  readonly args: Record<string, unknown>;
  readonly reason?: string;
  readonly requestedBy?: string;
  readonly abortSignal?: AbortSignal;
};

/** Decision returned by a {@link ToolApprovalGate}. */
export type ToolApprovalDecision = {
  readonly approved: boolean;
  readonly reason?: string;
};

/**
 * Port implemented by approval workflows. `@ai-toolkit/tools-approval`
 * ships the built-in gate; execution only depends on this interface.
 */
export interface ToolApprovalGate {
  request(request: ToolApprovalRequest): PromiseLike<ToolApprovalDecision>;
}

/**
 * Outcome of one tool invocation. It is always returned — failures are
 * reported as `success: false` with `error` set, never by fabricating an empty
 * success or by throwing.
 */
export type ToolExecutionResult = {
  readonly toolName: string;
  readonly toolCallId: string | undefined;
  readonly success: boolean;
  readonly output?: unknown;
  readonly error?: Error;
  readonly durationMs: number;
};

export type ExecuteToolOptions = {
  readonly toolCallId?: string;
  readonly abortSignal?: AbortSignal;
  readonly timeoutMs?: number;
  readonly messages?: ModelMessage[];
  readonly context?: unknown;
};
