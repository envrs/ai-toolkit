import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { createGitWorktreeBackend } from '@ai-toolkit/platform-sandbox';
import { createVerificationService } from '@ai-toolkit/verification-service';
import type {
  TaskSpec,
  VerificationManifest,
} from '@ai-toolkit/platform-contracts';
import { createLocalGitProvider, createPublisher } from './index';
import type { PublicationApproval } from './index';

const dirs: string[] = [];
afterAll(() => {
  for (const d of dirs) rmSync(d, { force: true, recursive: true });
});

function git(cwd: string, args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
}

async function fixture() {
  const base = mkdtempSync(join(tmpdir(), 'aitk-pub-'));
  dirs.push(base);
  const remote = join(base, 'remote.git');
  const repo = join(base, 'repo');
  execFileSync('git', ['init', '--bare', '-q', remote]);
  execFileSync('git', ['init', '-q', '-b', 'main', repo]);
  git(repo, ['config', 'user.email', 't@t']);
  git(repo, ['config', 'user.name', 't']);
  writeFileSync(join(repo, 'a.txt'), 'a\n');
  git(repo, ['add', '-A']);
  git(repo, ['commit', '-qm', 'init']);
  git(repo, ['remote', 'add', 'origin', remote]);
  git(repo, ['push', '-q', 'origin', 'main']);
  const sha = git(repo, ['rev-parse', 'HEAD']);

  const wsDir = mkdtempSync(join(tmpdir(), 'aitk-pub-ws-'));
  dirs.push(wsDir);
  const ws = await createGitWorktreeBackend({ workspacesDir: wsDir }).create({
    workspaceId: 'task_pub1',
    repositoryPath: repo,
    baseSha: sha,
  });
  await ws.writeFile('a.txt', 'a2\n');
  const identity = await ws.candidateIdentity();

  const task: TaskSpec = {
    schemaVersion: '1.0',
    taskId: 'task_pub1',
    projectId: 'proj_1',
    repository: {
      repositoryId: 'repo_1',
      provider: 'github',
      owner: 'o',
      name: 'r',
      baseSha: sha,
      targetBranch: 'main',
    },
    objective: 'update a.txt',
    acceptanceCriteria: [
      { id: 'ac1', description: 'a.txt says a2', verification: 'unit_test' },
    ],
    approvalPolicy: { mode: 'manual', publicationRequiresApproval: true },
    status: 'verified',
    version: 9,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const svc = createVerificationService({ verifierIdentity: 'test-verifier' });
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
  return { repo, remote, ws, task, manifest, svc, sha, patch: identity.patch };
}

function approvalFor(manifest: VerificationManifest): PublicationApproval {
  return {
    approvalId: 'appr_1',
    grantedBy: 'reviewer@khulnasoft',
    grantedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    nonce: 'nonce-1',
    candidateTreeSha: manifest.repository.candidateTreeSha,
    repositoryId: manifest.repository.repositoryId,
    baseSha: manifest.repository.baseSha,
    targetBranch: manifest.publication.targetBranch,
  };
}

function publisherFor(svc: ReturnType<typeof createVerificationService>) {
  return createPublisher({
    provider: createLocalGitProvider(),
    verificationPublicKeyPem: svc.publicKeyPem(),
  });
}

describe('publisher', () => {
  it('publishes a verified candidate as a draft PR after approval', async () => {
    const { repo, remote, task, manifest, svc, patch } = await fixture();
    const publisher = publisherFor(svc);
    const result = await publisher.publish({
      task,
      manifest,
      repositoryPath: repo,
      candidatePatch: patch,
      approval: approvalFor(manifest),
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.pr.draft).toBe(true);
      expect(result.pr.headBranch).toBe('aitk/task_pub1');
      expect(result.pr.baseBranch).toBe('main');
    }
    // Branch actually pushed to the bare remote.
    const refs = git(remote, [
      'for-each-ref',
      '--format=%(refname)',
      'refs/heads/',
    ]);
    expect(refs).toContain('refs/heads/aitk/task_pub1');
    // Remote branch contains the change.
    const content = execFileSync(
      'git',
      ['--git-dir', remote, 'show', 'aitk/task_pub1:a.txt'],
      { encoding: 'utf8' },
    );
    expect(content).toBe('a2\n');
  });

  it('is unaffected by post-verification workspace mutation (TOCTOU)', async () => {
    const { repo, ws, task, manifest, svc, patch } = await fixture();
    // Agent (or anyone) modifies the workspace after the manifest was issued.
    // The publisher never reads this workspace — publication still succeeds.
    await ws.writeFile('evil.txt', 'malicious\n');
    const publisher = publisherFor(svc);
    const result = await publisher.publish({
      task,
      manifest,
      repositoryPath: repo,
      candidatePatch: patch,
      approval: approvalFor(manifest),
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      const pushed = execFileSync(
        'git',
        [
          '--git-dir',
          join(repo, '..', 'remote.git'),
          'ls-tree',
          '-r',
          '--name-only',
          'aitk/task_pub1',
        ],
        { encoding: 'utf8' },
      );
      expect(pushed).not.toContain('evil.txt');
    }
  });

  it('rejects a tampered manifest signature', async () => {
    const { repo, task, manifest, svc, patch } = await fixture();
    const tampered: VerificationManifest = {
      ...manifest,
      candidate: { ...manifest.candidate, patchSha256: 'f'.repeat(64) },
    };
    const publisher = publisherFor(svc);
    const result = await publisher.publish({
      task,
      manifest: tampered,
      repositoryPath: repo,
      candidatePatch: patch,
      approval: approvalFor(manifest),
    });
    expect(result).toMatchObject({
      ok: false,
      reason: 'manifest_signature_invalid',
    });
  });

  it('rejects a manifest signed by an untrusted key id', async () => {
    const { repo, task, manifest, svc, patch } = await fixture();
    const publisher = createPublisher({
      provider: createLocalGitProvider(),
      verificationPublicKeyPem: svc.publicKeyPem(),
      trustedKeyIds: ['verifier-key-other'],
    });
    const result = await publisher.publish({
      task,
      manifest,
      repositoryPath: repo,
      candidatePatch: patch,
      approval: approvalFor(manifest),
    });
    expect(result).toMatchObject({
      ok: false,
      reason: 'manifest_signature_invalid',
    });
  });

  it('rejects when approval is missing or bound to a different candidate', async () => {
    const { repo, task, manifest, svc, patch } = await fixture();
    const publisher = publisherFor(svc);
    const noApproval = await publisher.publish({
      task,
      manifest,
      repositoryPath: repo,
      candidatePatch: patch,
    });
    expect(noApproval).toMatchObject({ ok: false, reason: 'approval_missing' });
    const wrongApproval = await publisher.publish({
      task,
      manifest,
      repositoryPath: repo,
      candidatePatch: patch,
      approval: { ...approvalFor(manifest), candidateTreeSha: '0'.repeat(40) },
    });
    expect(wrongApproval).toMatchObject({
      ok: false,
      reason: 'approval_mismatch',
    });
  });

  it('rejects an approval bound to a different repository', async () => {
    const { repo, task, manifest, svc, patch } = await fixture();
    const publisher = publisherFor(svc);
    const result = await publisher.publish({
      task,
      manifest,
      repositoryPath: repo,
      candidatePatch: patch,
      approval: {
        ...approvalFor(manifest),
        repositoryId: 'repo_other',
        baseSha: 'f'.repeat(40),
        targetBranch: 'release',
      },
    });
    expect(result).toMatchObject({ ok: false, reason: 'approval_mismatch' });
  });

  it('rejects a partially bound approval when approval is mandatory', async () => {
    const { repo, task, manifest, svc, patch } = await fixture();
    const publisher = publisherFor(svc);
    // All value bindings match, but nonce/expiry are absent → rejected.
    const partial: PublicationApproval = {
      approvalId: 'appr_partial',
      grantedBy: 'reviewer@khulnasoft',
      grantedAt: new Date().toISOString(),
      candidateTreeSha: manifest.repository.candidateTreeSha,
      repositoryId: manifest.repository.repositoryId,
      baseSha: manifest.repository.baseSha,
      targetBranch: manifest.publication.targetBranch,
    };
    const result = await publisher.publish({
      task,
      manifest,
      repositoryPath: repo,
      candidatePatch: patch,
      approval: partial,
    });
    expect(result).toMatchObject({ ok: false, reason: 'approval_mismatch' });
  });

  it('rejects an expired approval when approval is mandatory', async () => {
    const { repo, task, manifest, svc, patch } = await fixture();
    const publisher = publisherFor(svc);
    const result = await publisher.publish({
      task,
      manifest,
      repositoryPath: repo,
      candidatePatch: patch,
      approval: {
        ...approvalFor(manifest),
        expiresAt: new Date(Date.now() - 1000).toISOString(),
      },
    });
    expect(result).toMatchObject({ ok: false, reason: 'approval_expired' });
  });

  it('shares replay protection across publisher instances', async () => {
    const { repo, task, manifest, svc, patch } = await fixture();
    const { createInMemoryReplayProtection } = await import('./index');
    const replayProtection = createInMemoryReplayProtection();
    const mk = () =>
      createPublisher({
        provider: createLocalGitProvider(),
        verificationPublicKeyPem: svc.publicKeyPem(),
        replayProtection,
      });
    const p1 = mk();
    const p2 = mk();
    const approval = approvalFor(manifest);
    const [r1, r2] = await Promise.all([
      p1.publish({
        task,
        manifest,
        repositoryPath: repo,
        candidatePatch: patch,
        approval,
      }),
      p2.publish({
        task,
        manifest,
        repositoryPath: repo,
        candidatePatch: patch,
        approval: { ...approval, approvalId: 'appr_2' },
      }),
    ]);
    const oks = [r1, r2].filter(r => r.ok);
    const replays = [r1, r2].filter(
      r => !r.ok && r.reason === 'manifest_replay',
    );
    expect(oks).toHaveLength(1);
    expect(replays).toHaveLength(1);
  });

  it('rejects a patch that does not match the manifest digest', async () => {
    const { repo, task, manifest, svc } = await fixture();
    const publisher = publisherFor(svc);
    const result = await publisher.publish({
      task,
      manifest,
      repositoryPath: repo,
      candidatePatch: 'diff --git a/x b/x\n',
      approval: approvalFor(manifest),
    });
    expect(result).toMatchObject({ ok: false, reason: 'candidate_mismatch' });
  });

  it('rejects replayed manifests and consumed approvals', async () => {
    const { repo, task, manifest, svc, patch } = await fixture();
    const publisher = publisherFor(svc);
    const approval = approvalFor(manifest);
    const first = await publisher.publish({
      task,
      manifest,
      repositoryPath: repo,
      candidatePatch: patch,
      approval,
    });
    expect(first.ok).toBe(true);
    // Same manifest again → replay.
    const second = await publisher.publish({
      task,
      manifest,
      repositoryPath: repo,
      candidatePatch: patch,
      approval: { ...approval, approvalId: 'appr_2' },
    });
    expect(second).toMatchObject({ ok: false, reason: 'manifest_replay' });
  });

  it('rejects when the remote base has moved', async () => {
    const { repo, remote, task, manifest, svc, patch, sha } = await fixture();
    // Advance the remote main beyond the pinned base SHA.
    writeFileSync(join(repo, 'b.txt'), 'b\n');
    git(repo, ['add', '-A']);
    git(repo, ['commit', '-qm', 'advance main']);
    git(repo, ['push', '-q', 'origin', 'main']);
    const publisher = publisherFor(svc);
    const result = await publisher.publish({
      task,
      manifest,
      repositoryPath: repo,
      candidatePatch: patch,
      approval: approvalFor(manifest),
    });
    expect(result).toMatchObject({ ok: false, reason: 'provider_error' });
    if (!result.ok) {
      expect(result.detail).toContain('remote base changed');
    }
    void sha;
    void remote;
  });
});
