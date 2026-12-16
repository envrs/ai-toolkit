import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { createContainerBackend } from './index';

const dirs: string[] = [];
afterAll(() => {
  for (const d of dirs) rmSync(d, { force: true, recursive: true });
});

function git(cwd: string, args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
}

function makeRepo(): { repo: string; sha: string } {
  const repo = mkdtempSync(join(tmpdir(), 'aitk-docker-repo-'));
  dirs.push(repo);
  git(repo, ['init', '-q']);
  git(repo, ['config', 'user.email', 't@t']);
  git(repo, ['config', 'user.name', 't']);
  writeFileSync(join(repo, 'a.txt'), 'a\n');
  git(repo, ['add', '-A']);
  git(repo, ['commit', '-qm', 'init']);
  return { repo, sha: git(repo, ['rev-parse', 'HEAD']) };
}

describe('container backend', () => {
  it('runs commands inside a container with the workspace mounted', async () => {
    const { repo, sha } = makeRepo();
    const wsDir = mkdtempSync(join(tmpdir(), 'aitk-docker-ws-'));
    dirs.push(wsDir);
    const backend = createContainerBackend({ workspacesDir: wsDir });
    const ws = await backend.create({
      workspaceId: 'task_d1',
      repositoryPath: repo,
      baseSha: sha,
    });
    try {
      const res = await ws.exec('cat a.txt && touch made-in-container.txt');
      expect(res.exitCode).toBe(0);
      expect(res.stdout).toContain('a');
      // File written inside container is visible on the host mount.
      expect(await ws.readFile('made-in-container.txt')).toBe('');
      const id = await ws.candidateIdentity();
      expect(id.changedPaths).toContain('made-in-container.txt');
    } finally {
      await ws.destroy();
    }
  }, 60_000);
});
