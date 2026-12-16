import { resolve, sep } from 'node:path';
import type {
  RegisteredTool,
  ToolCapability,
  ToolExecutionContext,
  ToolResult,
} from '@ai-toolkit/platform-tool-registry';
import type { WorkspacePort } from '@ai-toolkit/platform-sandbox';

const ok = (output: unknown): ToolResult => ({ ok: true, output });
const fail = (code: string, message: string): ToolResult => ({
  ok: false,
  error: { code, message },
});

function resolveInWorkspace(workspace: WorkspacePort, path: string): string {
  const root = resolve(workspace.root);
  const target = resolve(root, path);
  if (target !== root && !target.startsWith(root + sep)) {
    throw new Error(`path escapes workspace: ${path}`);
  }
  return target;
}

function str(input: unknown, key: string): string {
  const v = (input as Record<string, unknown> | null)?.[key];
  if (typeof v !== 'string') throw new Error(`missing string field '${key}'`);
  return v;
}

/**
 * Built-in workspace capabilities (blueprint §7 tool surface). All handlers
 * are scoped to the workspace root — path escapes are rejected before any
 * filesystem access, and `shell.run_command` executes inside the workspace
 * backend (container when configured).
 */
export function createWorkspaceTools(
  workspace: WorkspacePort,
): RegisteredTool[] {
  const readFile: ToolCapability = {
    id: 'filesystem.read_file',
    version: '1.0',
    description: 'Read a UTF-8 file inside the task workspace.',
    inputSchema: {
      type: 'object',
      properties: { path: { type: 'string' } },
      required: ['path'],
    },
    risk: 'read',
    sandboxedOnly: true,
  };
  const listDir: ToolCapability = {
    id: 'filesystem.list_dir',
    version: '1.0',
    description: 'List directory entries inside the task workspace.',
    inputSchema: {
      type: 'object',
      properties: { path: { type: 'string' } },
    },
    risk: 'read',
    sandboxedOnly: true,
  };
  const writeFile: ToolCapability = {
    id: 'filesystem.write_file',
    version: '1.0',
    description:
      'Write a UTF-8 file inside the task workspace (creates parent dirs).',
    inputSchema: {
      type: 'object',
      properties: { path: { type: 'string' }, content: { type: 'string' } },
      required: ['path', 'content'],
    },
    risk: 'write',
    sandboxedOnly: true,
  };
  const applyPatch: ToolCapability = {
    id: 'filesystem.apply_patch',
    version: '1.0',
    description: 'Apply a unified diff patch inside the task workspace.',
    inputSchema: {
      type: 'object',
      properties: { patch: { type: 'string' } },
      required: ['patch'],
    },
    risk: 'write',
    sandboxedOnly: true,
  };
  const runCommand: ToolCapability = {
    id: 'shell.run_command',
    version: '1.0',
    description:
      'Run a shell command inside the task workspace (build/test/lint).',
    inputSchema: {
      type: 'object',
      properties: {
        command: { type: 'string' },
        timeoutMs: { type: 'number' },
      },
      required: ['command'],
    },
    risk: 'execute',
    sandboxedOnly: true,
  };

  const guard = async (fn: () => Promise<ToolResult>): Promise<ToolResult> => {
    try {
      return await fn();
    } catch (err) {
      return fail(
        'tool_error',
        err instanceof Error ? err.message : String(err),
      );
    }
  };

  return [
    {
      capability: readFile,
      handler: (input, ctx: ToolExecutionContext) =>
        guard(async () => {
          if (ctx.signal.aborted) return fail('cancelled', 'aborted');
          resolveInWorkspace(workspace, str(input, 'path'));
          return ok({ content: await workspace.readFile(str(input, 'path')) });
        }),
    },
    {
      capability: listDir,
      handler: (input, ctx: ToolExecutionContext) =>
        guard(async () => {
          if (ctx.signal.aborted) return fail('cancelled', 'aborted');
          const p =
            typeof (input as Record<string, unknown>)?.path === 'string'
              ? (input as Record<string, string>).path
              : '.';
          resolveInWorkspace(workspace, p);
          return ok({ entries: await workspace.listDir(p) });
        }),
    },
    {
      capability: writeFile,
      handler: (input, ctx: ToolExecutionContext) =>
        guard(async () => {
          if (ctx.signal.aborted) return fail('cancelled', 'aborted');
          const path = str(input, 'path');
          resolveInWorkspace(workspace, path);
          await workspace.writeFile(path, str(input, 'content'));
          return ok({ written: path });
        }),
    },
    {
      capability: applyPatch,
      handler: (input, ctx: ToolExecutionContext) =>
        guard(async () => {
          if (ctx.signal.aborted) return fail('cancelled', 'aborted');
          await workspace.applyPatch(str(input, 'patch'));
          return ok({ applied: true });
        }),
    },
    {
      capability: runCommand,
      handler: (input, ctx: ToolExecutionContext) =>
        guard(async () => {
          if (ctx.signal.aborted) return fail('cancelled', 'aborted');
          const timeoutMs =
            typeof (input as Record<string, unknown>)?.timeoutMs === 'number'
              ? (input as Record<string, number>).timeoutMs
              : undefined;
          const res = await workspace.exec(str(input, 'command'), {
            timeoutMs,
            env: { AITK_TASK_ID: ctx.taskId },
          });
          return ok({
            exitCode: res.exitCode,
            stdout: res.stdout,
            stderr: res.stderr,
            timedOut: res.timedOut,
          });
        }),
    },
  ];
}
