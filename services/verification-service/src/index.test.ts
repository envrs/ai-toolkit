import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { createGitWorktreeBackend } from '@ai-toolkit/platform-sandbox';
import type { TaskSpec } from '@ai-toolkit/platform-contracts';
import { createVerificationService } from './index';

const dirs: string[] = [];
afterAll(() => {
  for (const d of dirs) rmSync(d, { force: true, recursive: true });
});

function git(cwd: string, args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
}

async function fixture() {
  const repo = mkdtempSync(join(tmpdir(), 'aitk-ver-repo-'));
  dirs.push(repo);
  git(repo, ['init', '-q']);
  git(repo, ['config', 'user.email', 't@t']);
  git(repo, ['config', 'user.name', 't']);
  writeFileSync(join(repo, 'a.txt'), 'a\n');
  git(repo, ['add', '-A']);
  git(repo, ['commit', '-qm', 'init']);
  const sha = git(repo, ['rev-parse', 'HEAD']);
  const wsDir = mkdtempSync(join(tmpdir(), 'aitk-ver-ws-'));
  dirs.push(wsDir);
  const ws = await createGitWorktreeBackend({ workspacesDir: wsDir }).create({
    workspaceId: 'task_v1',
    repositoryPath: repo,
    baseSha: sha,
  });
  const task: TaskSpec = {
    schemaVersion: '1.0',
    taskId: 'task_v1',
    projectId: 'proj_1',
    repository: {
      repositoryId: 'repo_1',
      provider: 'github',
      owner: 'o',
      name: 'r',
      baseSha: sha,
    },
    objective: 'change a.txt',
    acceptanceCriteria: [
      { id: 'ac1', description: 'a.txt updated', verification: 'unit_test' },
    ],
    status: 'verifying',
    version: 5,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  return { repo, sha, ws, task };
}

describe('verification service', () => {
  it('verifies a clean candidate and signs the manifest', async () => {
    const { ws, task, sha } = await fixture();
    try {
      await ws.writeFile('a.txt', 'a2\n');
      const identity = await ws.candidateIdentity();
      const svc = createVerificationService({
        policy: {
          policyVersion: 'test-policy',
          checks: [
            {
              id: 'grep-a2',
              command: 'grep -q a2 a.txt',
              tool: 'grep',
              toolVersion: '1',
            },
          ],
        },
      });
      const manifest = await svc.verify({
        task,
        workspace: ws,
        candidate: {
          patchSha256: identity.patchSha256,
          treeSha: identity.treeSha,
          changedPaths: identity.changedPaths,
          artifactId: 'art_1',
        },
      });
      expect(manifest.verification.status).toBe('verified');
      expect(manifest.checks.map(c => `${c.id}:${c.status}`)).toEqual([
        'candidate-integrity:passed',
        'allowed-paths:passed',
        'grep-a2:passed',
      ]);
      expect(manifest.repository.baseSha).toBe(sha);
      expect(manifest.repository.candidateTreeSha).toBe(identity.treeSha);
      expect(manifest.publication.authorized).toBe(false);
      expect(manifest.signature.algorithm).toBe('ed25519');
      expect(typeof manifest.signature.value).toBe('string');
    } finally {
      await ws.destroy();
    }
  });

  it('fails when the supplied candidate identity does not match the workspace', async () => {
    const { ws, task } = await fixture();
    try {
      await ws.writeFile('a.txt', 'tampered\n');
      const svc = createVerificationService();
      const manifest = await svc.verify({
        task,
        workspace: ws,
        candidate: {
          patchSha256: 'deadbeef',
          treeSha: 'deadbeef',
          changedPaths: [],
          artifactId: 'art_1',
        },
      });
      expect(manifest.verification.status).toBe('failed');
      const integrity = manifest.checks.find(
        c => c.id === 'candidate-integrity',
      );
      expect(integrity?.status).toBe('failed');
    } finally {
      await ws.destroy();
    }
  });

  it('fails path-scope violations and propagates check failures', async () => {
    const { ws, task } = await fixture();
    try {
      await ws.writeFile('secrets/key.pem', 'x\n');
      const identity = await ws.candidateIdentity();
      const constrained: TaskSpec = {
        ...task,
        constraints: { forbiddenPaths: ['secrets'] },
      };
      const svc = createVerificationService({
        policy: {
          policyVersion: 'p',
          checks: [{ id: 'always-fail', command: 'exit 3' }],
        },
      });
      const manifest = await svc.verify({
        task: constrained,
        workspace: ws,
        candidate: {
          patchSha256: identity.patchSha256,
          treeSha: identity.treeSha,
          changedPaths: identity.changedPaths,
          artifactId: 'art_1',
        },
      });
      expect(manifest.verification.status).toBe('failed');
      expect(manifest.checks.find(c => c.id === 'allowed-paths')?.status).toBe(
        'failed',
      );
      expect(manifest.checks.find(c => c.id === 'always-fail')?.status).toBe(
        'failed',
      );
    } finally {
      await ws.destroy();
    }
  });
});
