import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import {
  createControlPlane,
  createInMemoryTaskStore,
} from '@ai-toolkit/control-plane';
import { createFakeModelPort } from '@ai-toolkit/platform-model-adapters';
import {
  createModelRouter,
  type ModelDescriptor,
} from '@ai-toolkit/platform-model-router';
import { createToolRegistry } from '@ai-toolkit/platform-tool-registry';
import { createGitWorktreeBackend } from '@ai-toolkit/platform-sandbox';
import { createInMemoryWorkflowEngine } from '@ai-toolkit/platform-workflow';
import { createVerificationService } from '@ai-toolkit/verification-service';
import type { SubmitTaskRequest } from '@ai-toolkit/platform-contracts';
import { createWorkflowWorker } from './index';

const dirs: string[] = [];
afterAll(() => {
  for (const d of dirs) rmSync(d, { force: true, recursive: true });
});

const descriptor: ModelDescriptor = {
  modelRef: 'fake:test-model',
  provider: 'fake',
  capabilities: {
    text: true,
    tools: true,
    vision: false,
    structuredOutput: false,
    streaming: false,
  },
  limits: { contextWindowTokens: 8000 },
  cost: {},
  qualityTier: 1,
  healthy: true,
};

const request: SubmitTaskRequest = {
  schemaVersion: '1.0',
  projectId: 'proj_1',
  repository: {
    repositoryId: 'repo_1',
    provider: 'github',
    owner: 'o',
    name: 'r',
    baseSha: '',
  },
  objective: 'add a greeting function',
  acceptanceCriteria: [
    { id: 'ac1', description: 'greeting exists', verification: 'unit_test' },
  ],
};

function git(cwd: string, args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
}

function makeRepo(): { repo: string; sha: string } {
  const repo = mkdtempSync(join(tmpdir(), 'aitk-worker-repo-'));
  dirs.push(repo);
  git(repo, ['init', '-q']);
  git(repo, ['config', 'user.email', 't@t']);
  git(repo, ['config', 'user.name', 't']);
  writeFileSync(join(repo, 'hello.txt'), 'hello\n');
  git(repo, ['add', '-A']);
  git(repo, ['commit', '-qm', 'init']);
  return { repo, sha: git(repo, ['rev-parse', 'HEAD']) };
}

function makeWorker(opts: { withVerification?: boolean } = {}) {
  const controlPlane = createControlPlane({ store: createInMemoryTaskStore() });
  const { repo, sha } = makeRepo();
  const model = createFakeModelPort({
    modelRef: 'fake:test-model',
    defaultResponse: { text: 'step complete', finishReason: 'stop' },
  });
  const req: SubmitTaskRequest = {
    ...request,
    repository: { ...request.repository, baseSha: sha },
  };
  const worker = createWorkflowWorker({
    controlPlane,
    engine: createInMemoryWorkflowEngine(),
    models: { 'fake:test-model': model },
    router: createModelRouter([descriptor]),
    tools: createToolRegistry(),
    workspaceBackend: createGitWorktreeBackend({
      workspacesDir: mkdtempSync(join(tmpdir(), 'aitk-worker-ws-')),
    }),
    repositoryPathFor: () => repo,
    verification:
      opts.withVerification === false ? undefined : createVerificationService(),
  });
  return { controlPlane, worker, req, repo, sha };
}

describe('workflow worker vertical slice', () => {
  it('drives a submitted task to verified with a signed manifest', async () => {
    const { controlPlane, worker, req } = makeWorker();
    const { task } = await controlPlane.submitTask(req);
    const result = await worker.runTask(
      task.taskId,
      new AbortController().signal,
    );
    expect(result.status).toBe('verified');
    expect(result.planId).toBeTruthy();
    expect(result.agentOutcomes).toHaveLength(7); // analyst, design, implement, test, 2 reviewers, report
    expect(result.manifestId).toBeTruthy();
    expect(result.verificationStatus).toBe('verified');

    const stored = await controlPlane.getTask(task.taskId);
    expect(stored?.task.status).toBe('verified');
    expect(stored!.events.length).toBeGreaterThan(3);
  });

  it('reports needs_changes when no verification service is configured', async () => {
    const { controlPlane, worker, req } = makeWorker({
      withVerification: false,
    });
    const { task } = await controlPlane.submitTask(req);
    const result = await worker.runTask(
      task.taskId,
      new AbortController().signal,
    );
    expect(result.status).toBe('needs_changes');
    const stored = await controlPlane.getTask(task.taskId);
    expect(stored?.task.status).toBe('needs_changes');
  });

  it('fails the task when the model errors', async () => {
    const controlPlane = createControlPlane({
      store: createInMemoryTaskStore(),
    });
    const { repo, sha } = makeRepo();
    const model = createFakeModelPort({
      modelRef: 'fake:test-model',
      defaultResponse: { text: '', finishReason: 'error' },
    });
    const worker = createWorkflowWorker({
      controlPlane,
      engine: createInMemoryWorkflowEngine(),
      models: { 'fake:test-model': model },
      router: createModelRouter([descriptor]),
      tools: createToolRegistry(),
      repositoryPathFor: () => repo,
      workspaceBackend: createGitWorktreeBackend({
        workspacesDir: mkdtempSync(join(tmpdir(), 'aitk-worker-ws-')),
      }),
      verification: createVerificationService(),
    });
    const req: SubmitTaskRequest = {
      ...request,
      repository: { ...request.repository, baseSha: sha },
    };
    const { task } = await controlPlane.submitTask(req);
    const result = await worker.runTask(
      task.taskId,
      new AbortController().signal,
    );
    expect(result.status).toBe('failed');
    const stored = await controlPlane.getTask(task.taskId);
    expect(stored?.task.status).toBe('failed');
  });
});
