import { AITOOLKITError } from '@ai-toolkit/provider';

/**
 * Error classes for the tool platform.
 *
 * Each error follows the repository marker pattern (`vercel.ai.error.<name>`)
 * and stamps the marker symbol on the instance so `isInstance` keeps working
 * across duplicated package copies.
 */

const toolNotFoundMarker = 'vercel.ai.error.AI_ToolNotFoundError';
const toolNotFoundSymbol = Symbol.for(toolNotFoundMarker);
export class ToolNotFoundError extends AITOOLKITError {
  private readonly [toolNotFoundSymbol] = true;
  readonly toolName: string;

  constructor({ toolName }: { toolName: string }) {
    super({
      name: 'AI_ToolNotFoundError',
      message: `Tool "${toolName}" is not registered.`,
    });
    this.toolName = toolName;
  }

  static isInstance(error: unknown): error is ToolNotFoundError {
    return AITOOLKITError.hasMarker(error, toolNotFoundMarker);
  }
}

const duplicateToolMarker = 'vercel.ai.error.AI_ToolDuplicateError';
const duplicateToolSymbol = Symbol.for(duplicateToolMarker);
export class DuplicateToolError extends AITOOLKITError {
  private readonly [duplicateToolSymbol] = true;
  readonly toolName: string;

  constructor({ toolName }: { toolName: string }) {
    super({
      name: 'AI_ToolDuplicateError',
      message: `Tool "${toolName}" is already registered.`,
    });
    this.toolName = toolName;
  }

  static isInstance(error: unknown): error is DuplicateToolError {
    return AITOOLKITError.hasMarker(error, duplicateToolMarker);
  }
}

const permissionDeniedMarker = 'vercel.ai.error.AI_ToolPermissionDeniedError';
const permissionDeniedSymbol = Symbol.for(permissionDeniedMarker);
export class ToolPermissionDeniedError extends AITOOLKITError {
  private readonly [permissionDeniedSymbol] = true;
  readonly toolName: string;
  readonly reason: string | undefined;

  constructor({ toolName, reason }: { toolName: string; reason?: string }) {
    super({
      name: 'AI_ToolPermissionDeniedError',
      message: `Permission denied for tool "${toolName}"${reason ? `: ${reason}` : '.'}`,
    });
    this.toolName = toolName;
    this.reason = reason;
  }

  static isInstance(error: unknown): error is ToolPermissionDeniedError {
    return AITOOLKITError.hasMarker(error, permissionDeniedMarker);
  }
}

const approvalDeniedMarker = 'vercel.ai.error.AI_ToolApprovalDeniedError';
const approvalDeniedSymbol = Symbol.for(approvalDeniedMarker);
export class ToolApprovalDeniedError extends AITOOLKITError {
  private readonly [approvalDeniedSymbol] = true;
  readonly toolName: string;
  readonly reason: string | undefined;

  constructor({ toolName, reason }: { toolName: string; reason?: string }) {
    super({
      name: 'AI_ToolApprovalDeniedError',
      message: `Execution of tool "${toolName}" was not approved${reason ? `: ${reason}` : '.'}`,
    });
    this.toolName = toolName;
    this.reason = reason;
  }

  static isInstance(error: unknown): error is ToolApprovalDeniedError {
    return AITOOLKITError.hasMarker(error, approvalDeniedMarker);
  }
}

const inputValidationMarker = 'vercel.ai.error.AI_ToolInputValidationError';
const inputValidationSymbol = Symbol.for(inputValidationMarker);
export class ToolInputValidationError extends AITOOLKITError {
  private readonly [inputValidationSymbol] = true;
  readonly toolName: string;

  constructor({ toolName, cause }: { toolName: string; cause?: unknown }) {
    const detail = cause instanceof Error ? cause.message : undefined;
    super({
      name: 'AI_ToolInputValidationError',
      message: `Input for tool "${toolName}" did not match its input schema${detail ? `: ${detail}` : '.'}`,
      cause,
    });
    this.toolName = toolName;
  }

  static isInstance(error: unknown): error is ToolInputValidationError {
    return AITOOLKITError.hasMarker(error, inputValidationMarker);
  }
}

const timeoutMarker = 'vercel.ai.error.AI_ToolTimeoutError';
const timeoutSymbol = Symbol.for(timeoutMarker);
export class ToolTimeoutError extends AITOOLKITError {
  private readonly [timeoutSymbol] = true;
  readonly toolName: string;
  readonly timeoutMs: number;

  constructor({
    toolName,
    timeoutMs,
  }: {
    toolName: string;
    timeoutMs: number;
  }) {
    super({
      name: 'AI_ToolTimeoutError',
      message: `Tool "${toolName}" exceeded its ${timeoutMs}ms timeout.`,
    });
    this.toolName = toolName;
    this.timeoutMs = timeoutMs;
  }

  static isInstance(error: unknown): error is ToolTimeoutError {
    return AITOOLKITError.hasMarker(error, timeoutMarker);
  }
}
