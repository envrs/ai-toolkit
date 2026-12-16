import {
  type ModelMessage,
  safeValidateTypes,
} from '@ai-toolkit/provider-utils';
import {
  ToolApprovalDeniedError,
  ToolInputValidationError,
  ToolNotFoundError,
  ToolPermissionDeniedError,
  ToolTimeoutError,
  type ExecuteToolOptions,
  type Tool,
  type ToolApprovalGate,
  type ToolExecutionResult,
  type ToolPermissionChecker,
  type ToolRegistry,
} from '@ai-toolkit/tools';

export type {
  ExecuteToolOptions,
  ToolExecutionResult,
} from '@ai-toolkit/tools';

/**
 * Tool execution engine.
 *
 * Runs a single pipeline for every invocation:
 * registry lookup -> permission check -> input validation -> approval ->
 * execution with abort/timeout handling. Failures are reported as
 * `success: false` with a typed `error`; nothing is fabricated as successful.
 */

export type ToolExecutorOptions = {
  readonly registry: ToolRegistry;
  readonly permissions?: ToolPermissionChecker;
  readonly approval?: ToolApprovalGate;
  /** Timeout applied when an invocation does not specify one. */
  readonly defaultTimeoutMs?: number;
  /** Default conversation messages handed to the tool. */
  readonly messages?: ModelMessage[];
  /** Default per-tool context handed to the tool. */
  readonly context?: unknown;
  /** Identifier of the caller recorded on approval requests. */
  readonly requestedBy?: string;
};

export type ToolCall = {
  readonly toolName: string;
  readonly args: Record<string, unknown>;
  readonly options?: ExecuteToolOptions;
};

export interface ToolExecutor {
  execute(
    toolName: string,
    args: Record<string, unknown>,
    options?: ExecuteToolOptions,
  ): Promise<ToolExecutionResult>;

  /** Runs calls in parallel while preserving input order in the results. */
  executeBatch(
    calls: readonly ToolCall[],
    options?: ExecuteToolOptions,
  ): Promise<readonly ToolExecutionResult[]>;

  /**
   * Streams chunks when the tool returns an async iterable; otherwise yields a
   * single result carrying the tool's return value.
   */
  executeStream(
    toolName: string,
    args: Record<string, unknown>,
    options?: ExecuteToolOptions,
  ): AsyncIterable<ToolExecutionResult>;
}

function isAsyncIterable(value: unknown): value is AsyncIterable<unknown> {
  return (
    value != null &&
    typeof (value as { [Symbol.asyncIterator]?: unknown })[
      Symbol.asyncIterator
    ] === 'function'
  );
}

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}

function abortError(): Error {
  const error = new Error('Tool execution aborted.');
  error.name = 'AbortError';
  return error;
}

export function createToolExecutor(options: ToolExecutorOptions): ToolExecutor {
  const { registry, permissions, approval } = options;
  let callCounter = 0;

  async function* runTool(
    toolName: string,
    args: Record<string, unknown>,
    executeOptions: ExecuteToolOptions | undefined,
  ): AsyncGenerator<unknown, void, void> {
    const tool = registry.get(toolName);
    if (tool === undefined) {
      throw new ToolNotFoundError({ toolName });
    }

    if (permissions) {
      const decision = await permissions.check(toolName, args);
      if (!decision.allowed) {
        throw new ToolPermissionDeniedError({
          toolName,
          reason: decision.reason,
        });
      }
    }

    const validation = await safeValidateTypes({
      value: args,
      schema: tool.inputSchema,
    });
    if (!validation.success) {
      throw new ToolInputValidationError({
        toolName,
        cause: validation.error,
      });
    }
    const input = validation.value;

    const toolCallId = executeOptions?.toolCallId ?? `call_${++callCounter}`;
    const messages = executeOptions?.messages ?? options.messages ?? [];
    const context = executeOptions?.context ?? options.context;

    const needsApproval =
      typeof tool.needsApproval === 'function'
        ? Boolean(
            await tool.needsApproval(input as never, {
              toolCallId,
              messages,
              experimental_context: context,
            }),
          )
        : tool.needsApproval === true;

    if (needsApproval) {
      if (!approval) {
        throw new ToolApprovalDeniedError({
          toolName,
          reason: 'Tool requires approval but no approval gate is configured.',
        });
      }
      const decision = await approval.request({
        toolName,
        args: input as Record<string, unknown>,
        requestedBy: options.requestedBy,
        abortSignal: executeOptions?.abortSignal,
      });
      if (!decision.approved) {
        throw new ToolApprovalDeniedError({
          toolName,
          reason: decision.reason,
        });
      }
    }

    const execute = (tool as Tool<unknown, unknown>).execute;
    if (typeof execute !== 'function') {
      throw new Error(`Tool "${toolName}" has no execute function.`);
    }

    const controller = new AbortController();
    const externalSignal = executeOptions?.abortSignal;
    const onExternalAbort = () => controller.abort(externalSignal?.reason);
    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort(externalSignal.reason);
      } else {
        externalSignal.addEventListener('abort', onExternalAbort, {
          once: true,
        });
      }
    }

    const timeoutMs = executeOptions?.timeoutMs ?? options.defaultTimeoutMs;
    let timedOut = false;
    const timer =
      timeoutMs !== undefined
        ? setTimeout(() => {
            timedOut = true;
            controller.abort();
          }, timeoutMs)
        : undefined;

    const rejection = (): Error =>
      timedOut
        ? new ToolTimeoutError({ toolName, timeoutMs: timeoutMs! })
        : abortError();

    // Races a tool-owned promise against abort/timeout so a tool that ignores
    // its abort signal still cannot hang the caller.
    const guard = <T>(promise: PromiseLike<T>): Promise<T> =>
      new Promise<T>((resolve, reject) => {
        if (controller.signal.aborted) {
          reject(rejection());
          return;
        }
        const onAbort = () => reject(rejection());
        controller.signal.addEventListener('abort', onAbort, {
          once: true,
        });
        Promise.resolve(promise).then(
          value => {
            controller.signal.removeEventListener('abort', onAbort);
            resolve(value);
          },
          error => {
            controller.signal.removeEventListener('abort', onAbort);
            reject(error);
          },
        );
      });

    try {
      if (controller.signal.aborted) {
        throw rejection();
      }

      const result = execute(input, {
        toolCallId,
        messages,
        abortSignal: controller.signal,
        context,
        experimental_context: context,
      });

      if (isAsyncIterable(result)) {
        const iterator = result[Symbol.asyncIterator]();
        try {
          while (true) {
            const step = await guard(iterator.next());
            if (step.done) break;
            yield step.value;
          }
        } finally {
          // Best effort: do not block on a broken iterator's cleanup.
          try {
            const closed = iterator.return?.();
            if (closed) void Promise.resolve(closed).catch(() => {});
          } catch {
            // ignore cleanup failures
          }
        }
      } else {
        yield await guard(Promise.resolve(result));
      }
    } catch (error) {
      if (timedOut) {
        throw new ToolTimeoutError({ toolName, timeoutMs: timeoutMs! });
      }
      if (externalSignal?.aborted) {
        throw abortError();
      }
      throw error;
    } finally {
      if (timer !== undefined) clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    }
  }

  const executor: ToolExecutor = {
    async execute(toolName, args, executeOptions) {
      const startedAt = performance.now();
      try {
        const chunks: unknown[] = [];
        for await (const chunk of runTool(toolName, args, executeOptions)) {
          chunks.push(chunk);
        }
        const output = chunks.length === 1 ? chunks[0] : chunks;
        return {
          toolName,
          toolCallId: executeOptions?.toolCallId,
          success: true,
          output,
          durationMs: Math.max(0, performance.now() - startedAt),
        };
      } catch (error) {
        return {
          toolName,
          toolCallId: executeOptions?.toolCallId,
          success: false,
          error: toError(error),
          durationMs: Math.max(0, performance.now() - startedAt),
        };
      }
    },

    executeBatch(calls, executeOptions) {
      return Promise.all(
        calls.map(call =>
          executor.execute(call.toolName, call.args, {
            ...executeOptions,
            ...call.options,
          }),
        ),
      );
    },

    async *executeStream(toolName, args, executeOptions) {
      const startedAt = performance.now();
      try {
        for await (const chunk of runTool(toolName, args, executeOptions)) {
          yield {
            toolName,
            toolCallId: executeOptions?.toolCallId,
            success: true,
            output: chunk,
            durationMs: Math.max(0, performance.now() - startedAt),
          };
        }
      } catch (error) {
        yield {
          toolName,
          toolCallId: executeOptions?.toolCallId,
          success: false,
          error: toError(error),
          durationMs: Math.max(0, performance.now() - startedAt),
        };
      }
    },
  };

  return executor;
}
