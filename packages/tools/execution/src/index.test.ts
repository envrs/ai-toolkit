import { type Schema, tool } from '@ai-toolkit/provider-utils';
import {
  createToolRegistry,
  ToolApprovalDeniedError,
  ToolInputValidationError,
  ToolNotFoundError,
  ToolPermissionDeniedError,
  ToolTimeoutError,
  type Tool,
  type ToolApprovalDecision,
  type ToolApprovalGate,
  type ToolApprovalRequest,
  type ToolPermissionChecker,
} from '@ai-toolkit/tools';
import { describe, expect, it, vi } from 'vitest';
import { createToolExecutor } from './index';

/**
 * Structural fakes for the permission/approval ports. The shipped
 * implementations are tested in `@ai-toolkit/tools-permissions` and
 * `@ai-toolkit/tools-approval`; these keep the execution tests dependency-free.
 */
function createTestGate(): ToolApprovalGate & {
  pending: ToolApprovalRequest[];
  settle(index: number, decision: ToolApprovalDecision): void;
} {
  const requests: Array<{
    request: ToolApprovalRequest;
    resolve: (decision: ToolApprovalDecision) => void;
  }> = [];

  return {
    get pending() {
      return requests.map(entry => entry.request);
    },
    request(request) {
      return new Promise<ToolApprovalDecision>(resolve => {
        requests.push({ request, resolve });
      });
    },
    settle(index, decision) {
      const [entry] = requests.splice(index, 1);
      entry!.resolve(decision);
    },
  };
}

function denyPolicy(toolName: string): ToolPermissionChecker {
  return {
    check: name =>
      name === toolName
        ? { allowed: false, reason: `Tool "${name}" is denied by policy.` }
        : { allowed: true },
  };
}

/** Hand-written schema so tests don't depend on zod. */
function objectSchema<T extends Record<string, unknown>>(
  required: readonly (keyof T & string)[],
): Schema<T> {
  return {
    [Symbol.for('vercel.ai.schema')]: true,
    _type: undefined as unknown as T,
    jsonSchema: {
      type: 'object',
      properties: Object.fromEntries(
        required.map(key => [key, { type: 'string' }]),
      ),
      required: [...required],
      additionalProperties: false,
    },
    validate(value: unknown) {
      if (typeof value !== 'object' || value === null) {
        return { success: false, error: new Error('expected an object') };
      }
      for (const key of required) {
        if (typeof (value as Record<string, unknown>)[key] !== 'string') {
          return {
            success: false,
            error: new Error(`"${key}" must be a string`),
          };
        }
      }
      return { success: true, value: value as T };
    },
  } as unknown as Schema<T>;
}

function echoTool(
  execute = vi.fn(async (input: { text: string }) => input.text),
) {
  const t = tool({
    description: 'Echo text',
    inputSchema: objectSchema<{ text: string }>(['text']),
    execute,
  });
  return { tool: t, execute };
}

describe('createToolExecutor', () => {
  it('executes a registered tool with validated input', async () => {
    const registry = createToolRegistry();
    const { tool: echo, execute } = echoTool();
    registry.register('echo', echo);

    const executor = createToolExecutor({ registry });
    const result = await executor.execute(
      'echo',
      { text: 'hello' },
      { toolCallId: 'call-1' },
    );

    expect(execute).toHaveBeenCalledTimes(1);
    expect(execute.mock.calls[0]![0]).toEqual({ text: 'hello' });
    expect(result).toMatchObject({
      toolName: 'echo',
      toolCallId: 'call-1',
      success: true,
      output: 'hello',
    });
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
  });

  it('fails with ToolNotFoundError for unknown tools', async () => {
    const executor = createToolExecutor({ registry: createToolRegistry() });
    const result = await executor.execute('missing', {});

    expect(result.success).toBe(false);
    expect(ToolNotFoundError.isInstance(result.error)).toBe(true);
  });

  it('rejects calls denied by the permission policy without running the tool', async () => {
    const registry = createToolRegistry();
    const { tool: echo, execute } = echoTool();
    registry.register('echo', echo);

    const executor = createToolExecutor({
      registry,
      permissions: denyPolicy('echo'),
    });
    const result = await executor.execute('echo', { text: 'hi' });

    expect(execute).not.toHaveBeenCalled();
    expect(result.success).toBe(false);
    expect(ToolPermissionDeniedError.isInstance(result.error)).toBe(true);
  });

  it('rejects input that fails schema validation without running the tool', async () => {
    const registry = createToolRegistry();
    const { tool: echo, execute } = echoTool();
    registry.register('echo', echo);

    const executor = createToolExecutor({ registry });
    const result = await executor.execute('echo', { text: 42 });

    expect(execute).not.toHaveBeenCalled();
    expect(result.success).toBe(false);
    expect(ToolInputValidationError.isInstance(result.error)).toBe(true);
  });

  it('parks execution for approval and runs once approved', async () => {
    const registry = createToolRegistry();
    const execute = vi.fn(async (input: { text: string }) => input.text);
    registry.register(
      'echo',
      tool({
        inputSchema: objectSchema<{ text: string }>(['text']),
        needsApproval: true,
        execute,
      }),
    );
    const gate = createTestGate();
    const executor = createToolExecutor({ registry, approval: gate });

    const pending = executor.execute('echo', { text: 'hi' });
    await vi.waitFor(() => expect(gate.pending).toHaveLength(1));
    expect(execute).not.toHaveBeenCalled();

    gate.settle(0, { approved: true });

    const result = await pending;
    expect(execute).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ success: true, output: 'hi' });
  });

  it('does not run approval-gated tools when rejected', async () => {
    const registry = createToolRegistry();
    const execute = vi.fn(async () => 'never');
    registry.register(
      'danger',
      tool({
        inputSchema: objectSchema<{ text: string }>(['text']),
        needsApproval: true,
        execute,
      }),
    );
    const gate = createTestGate();
    const executor = createToolExecutor({ registry, approval: gate });

    const pending = executor.execute('danger', { text: 'rm -rf' });
    await vi.waitFor(() => expect(gate.pending).toHaveLength(1));
    gate.settle(0, { approved: false, reason: 'nope' });

    const result = await pending;
    expect(execute).not.toHaveBeenCalled();
    expect(result.success).toBe(false);
    expect(ToolApprovalDeniedError.isInstance(result.error)).toBe(true);
    expect(result.error?.message).toContain('nope');
  });

  it('denies approval-gated tools when no approval gate is configured', async () => {
    const registry = createToolRegistry();
    const execute = vi.fn(async () => 'never');
    registry.register(
      'danger',
      tool({
        inputSchema: objectSchema<{ text: string }>(['text']),
        needsApproval: true,
        execute,
      }),
    );

    const result = await createToolExecutor({ registry }).execute('danger', {
      text: 'x',
    });

    expect(execute).not.toHaveBeenCalled();
    expect(ToolApprovalDeniedError.isInstance(result.error)).toBe(true);
  });

  it('supports needsApproval predicates', async () => {
    const registry = createToolRegistry();
    const execute = vi.fn(async (input: { text: string }) => input.text);
    registry.register(
      'echo',
      tool({
        inputSchema: objectSchema<{ text: string }>(['text']),
        needsApproval: input => input.text === 'danger',
        execute,
      }),
    );
    const gate = createTestGate();
    const executor = createToolExecutor({ registry, approval: gate });

    const safe = await executor.execute('echo', { text: 'ok' });
    expect(safe.success).toBe(true);
    expect(gate.pending).toHaveLength(0);

    const pending = executor.execute('echo', { text: 'danger' });
    await vi.waitFor(() => expect(gate.pending).toHaveLength(1));
    gate.settle(0, { approved: true });
    await expect(pending).resolves.toMatchObject({
      success: true,
      output: 'danger',
    });
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it('reports tool exceptions as failed results', async () => {
    const registry = createToolRegistry();
    const boom = tool({
      inputSchema: objectSchema<{ text: string }>(['text']),
      execute: async (_input: { text: string }): Promise<string> => {
        throw new Error('boom');
      },
    });
    registry.register('boom', boom);

    const result = await createToolExecutor({ registry }).execute('boom', {
      text: 'x',
    });

    expect(result.success).toBe(false);
    expect(result.error?.message).toBe('boom');
  });

  it('aborts in-flight execution when the signal fires', async () => {
    const registry = createToolRegistry();
    const slow = tool({
      inputSchema: objectSchema<{ text: string }>(['text']),
      execute: (_input, { abortSignal }) =>
        new Promise<string>((_resolve, reject) => {
          abortSignal?.addEventListener('abort', () =>
            reject(new Error('cancelled')),
          );
        }),
    });
    registry.register('slow', slow);
    const executor = createToolExecutor({ registry });
    const controller = new AbortController();

    const pending = executor.execute(
      'slow',
      { text: 'x' },
      { abortSignal: controller.signal },
    );
    controller.abort();

    const result = await pending;
    expect(result.success).toBe(false);
    expect(result.error?.name).toBe('AbortError');
  });

  it('enforces timeouts with ToolTimeoutError', async () => {
    const registry = createToolRegistry();
    const slow = tool({
      inputSchema: objectSchema<{ text: string }>(['text']),
      execute: (_input, { abortSignal }) =>
        new Promise<string>(() => {
          abortSignal?.addEventListener('abort', () => {});
        }),
    });
    registry.register('slow', slow);
    const executor = createToolExecutor({
      registry,
      defaultTimeoutMs: 20,
    });

    const result = await executor.execute('slow', { text: 'x' });

    expect(result.success).toBe(false);
    expect(ToolTimeoutError.isInstance(result.error)).toBe(true);
  });

  it('collects chunks from tools that return an async iterable', async () => {
    const registry = createToolRegistry();
    registry.register(
      'stream',
      tool({
        inputSchema: objectSchema<{ text: string }>(['text']),
        execute: async function* (input) {
          yield `${input.text}:1`;
          yield `${input.text}:2`;
        },
      }),
    );
    const executor = createToolExecutor({ registry });

    const result = await executor.execute('stream', { text: 'a' });
    expect(result.success).toBe(true);
    expect(result.output).toEqual(['a:1', 'a:2']);
  });

  it('streams individual chunks through executeStream', async () => {
    const registry = createToolRegistry();
    registry.register(
      'stream',
      tool({
        inputSchema: objectSchema<{ text: string }>(['text']),
        execute: async function* (input) {
          yield `${input.text}:1`;
          yield `${input.text}:2`;
        },
      }),
    );
    const executor = createToolExecutor({ registry });

    const outputs: unknown[] = [];
    for await (const chunk of executor.executeStream('stream', { text: 'a' })) {
      expect(chunk.success).toBe(true);
      outputs.push(chunk.output);
    }
    expect(outputs).toEqual(['a:1', 'a:2']);
  });

  it('yields a single failed result when executeStream fails', async () => {
    const registry = createToolRegistry();
    const executor = createToolExecutor({ registry });

    const results = [];
    for await (const chunk of executor.executeStream('missing', {})) {
      results.push(chunk);
    }

    expect(results).toHaveLength(1);
    expect(results[0]!.success).toBe(false);
    expect(ToolNotFoundError.isInstance(results[0]!.error)).toBe(true);
  });

  it('runs executeBatch in parallel and preserves order', async () => {
    const registry = createToolRegistry();
    const order: string[] = [];
    registry.register(
      'echo',
      tool({
        inputSchema: objectSchema<{ text: string }>(['text']),
        execute: async (input: { text: string }) => {
          order.push(`start:${input.text}`);
          await new Promise(resolve =>
            setTimeout(resolve, input.text === 'a' ? 15 : 1),
          );
          order.push(`end:${input.text}`);
          return input.text;
        },
      }),
    );
    const executor = createToolExecutor({ registry });

    const results = await executor.executeBatch([
      { toolName: 'echo', args: { text: 'a' } },
      { toolName: 'echo', args: { text: 'b' } },
    ]);

    expect(results.map(result => result.output)).toEqual(['a', 'b']);
    // b finishes before a, proving parallel execution
    expect(order.indexOf('end:b')).toBeLessThan(order.indexOf('end:a'));
  });
});
