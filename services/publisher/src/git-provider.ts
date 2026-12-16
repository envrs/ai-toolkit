import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { createId } from '@ai-toolkit/platform-contracts';
import type { DraftPr, GitProviderPort } from './types';

const execFileAsync = promisify(execFile);

async function git(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync('git', args, { cwd });
  return stdout.trim();
}

async function gitRaw(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync('git', args, { cwd });
  return stdout;
}

/**
 * Local/dev GitProviderPort: materializes the candidate patch on top of the
 * pinned `baseSha` in a temporary worktree of `repositoryPath`, verifies the
 * staged tree hash, confirms the remote base branch still points at the
 * pinned base, commits, and pushes to `remoteName` (default 'origin')
 * without force. It records a draft-PR object locally — it does NOT create a
 * real remote pull request. Production uses a GitHub App adapter behind the
 * same port.
 */
export function createLocalGitProvider(
  options: { remoteName?: string } = {},
): GitProviderPort {
  const remote = options.remoteName ?? 'origin';
  return {
    async createDraftPr({
      repositoryPath,
      headBranch,
      baseBranch,
      baseSha,
      expectedTreeSha,
      title,
      body,
      patch,
    }) {
      const workDir = await mkdtemp(join(tmpdir(), 'aitk-publish-'));
      const wt = join(workDir, 'wt');
      try {
        // Materialize at the pinned commit, never a moved branch head.
        await git(repositoryPath, ['worktree', 'add', '--detach', wt, baseSha]);
        if (patch) {
          const patchFile = join(workDir, 'candidate.patch');
          await writeFile(patchFile, patch);
          // --index stages the patch atomically so the index and working
          // tree both reflect the candidate before write-tree/commit.
          await git(wt, [
            'apply',
            '--index',
            '--whitespace=nowarn',
            patchFile,
          ]);
        }
        await git(wt, ['add', '-A']);
        // Defense in depth: the staged tree must equal the verified candidate.
        if (expectedTreeSha) {
          const treeSha = await git(wt, ['write-tree']);
          if (treeSha !== expectedTreeSha) {
            throw new Error(
              `candidate tree mismatch: expected ${expectedTreeSha}, got ${treeSha}`,
            );
          }
        }
        // The remote base must not have moved since verification.
        const lsRemote = await gitRaw(repositoryPath, [
          'ls-remote',
          remote,
          `refs/heads/${baseBranch}`,
        ]);
        const remoteBaseSha = lsRemote.split(/\s+/)[0];
        if (remoteBaseSha && remoteBaseSha !== baseSha) {
          throw new Error(
            `remote base changed: ${baseBranch} is ${remoteBaseSha}, expected ${baseSha}`,
          );
        }
        await git(wt, ['checkout', '-b', headBranch]);
        await git(wt, [
          '-c',
          'user.email=publisher@aitk.local',
          '-c',
          'user.name=aitk-publisher',
          'commit',
          '-qm',
          title,
        ]);
        // Plain push — never force.
        await git(wt, ['push', remote, `${headBranch}:${headBranch}`]);
        return {
          prId: createId('pr'),
          headBranch,
          baseBranch,
          title,
          draft: true,
          createdAt: new Date().toISOString(),
        } satisfies DraftPr;
      } finally {
        await git(repositoryPath, ['worktree', 'remove', '--force', wt]).catch(
          () => undefined,
        );
        await rm(workDir, { force: true, recursive: true });
      }
    },
  };
}
