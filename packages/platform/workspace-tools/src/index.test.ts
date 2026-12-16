import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { createGitWorktreeBackend } from '@ai-toolkit/platform-sandbox';
import {
  createToolRegistry,
  createPolicyBroker,
} from '@ai-toolkit/platform-tool-registry';
import { createWorkspaceTools } from './index';
import type { RegisteredTool } from '@ai-toolkit/platform-tool-registry';

const dirs: string[] = [];
afterAll(() => {
  for (const d of dirs) rmSync(d, { force: true, recursive: true });
});

function git(cwd: string, args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
}

async function makeWorkspace() {
  const repo = mkdtempSync(join(tmpdir(), 'aitk-wstools-repo-'));
  dirs.push(repo);
  git(repo, ['init', '-q']);
  git(repo, ['config', 'user.email', 't@t']);
  git(repo, ['config', 'user.name', 't']);
  writeFileSync(join(repo, 'base.txt'), 'base\n');
  git(repo, ['add', '-A']);
  git(repo, ['commit', '-qm', 'init']);
  const sha = git(repo, ['rev-parse', 'HEAD']);
  const wsDir = mkdtempSync(join(tmpdir(), 'aitk-wstools-ws-'));
  dirs.push(wsDir);
  const ws = await createGitWorktreeBackend({ workspacesDir: wsDir }).create({
    workspaceId: 'task_t1',
    repositoryPath: repo,
    baseSha: sha,
  });
  return { repo, ws };
}

function registryFor(ws: Awaited<ReturnType<typeof makeWorkspace>>['ws']): {
  registry: ReturnType<typeof createToolRegistry>;
  broker: ReturnType<typeof createPolicyBroker>;
} {
  const registry = createToolRegistry(createWorkspaceTools(ws));
  const broker = createPolicyBroker({ workspaceRoot: ws.root });
  return { registry, broker };
}

async function invoke(
  tool: RegisteredTool,
  input: unknown,
  ws: { root: string },
) {
  return tool.handler(input, {
    taskId: 'task_t1',
    workspaceRoot: ws.root,
    signal: new AbortController().signal,
  });
}

describe('workspace tools', () => {
  it('reads, writes, lists and runs commands inside the workspace', async () => {
    const { ws } = await makeWorkspace();
    try {
      const { registry } = registryFor(ws);
      const read = registry.get('filesystem.read_file')!;
      const write = registry.get('filesystem.write_file')!;
      const list = registry.get('filesystem.list_dir')!;
      const run = registry.get('shell.run_command')!;

      expect((await invoke(read, { path: 'base.txt' }, ws)).output).toEqual({
        content: 'base\n',
      });
      expect(
        (
          await invoke(
            write,
            { path: 'src/new.ts', content: 'export {}\n' },
            ws,
          )
        ).ok,
      ).toBe(true);
      const entries = (await invoke(list, {}, ws)).output as {
        entries: { path: string }[];
      };
      expect(entries.entries.map(e => e.path)).toContain('src');
      const srcEntries = (await invoke(list, { path: 'src' }, ws)).output as {
        entries: { path: string }[];
      };
      expect(srcEntries.entries.map(e => e.path)).toContain('src/new.ts');
      const cmd = await invoke(run, { command: 'cat src/new.ts' }, ws);
      expect(cmd.ok).toBe(true);
      expect((cmd.output as { stdout: string }).stdout).toContain('export');
    } finally {
      await ws.destroy();
    }
  });

  it('rejects path escapes at the handler level', async () => {
    const { ws } = await makeWorkspace();
    try {
      const { registry } = registryFor(ws);
      const read = registry.get('filesystem.read_file')!;
      const res = await invoke(read, { path: '../../etc/passwd' }, ws);
      expect(res.ok).toBe(false);
      expect(res.error?.code).toBe('tool_error');
    } finally {
      await ws.destroy();
    }
  });
});
