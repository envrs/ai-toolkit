import { execFileSync } from 'node:child_process';
import {
  indexRepository,
  type IndexRepositoryOptions,
  type RepoIndex,
} from '@ai-toolkit/platform-repo-index';
import { createId, ID_PREFIXES } from '@ai-toolkit/platform-contracts';

export interface IndexJobRequest {
  repositoryId: string;
  /** Local directory containing the repository checkout/snapshot. */
  rootPath: string;
  /**
   * Commit SHA to bind the index to. When omitted, resolved via
   * `git rev-parse HEAD`; falls back to 'uncommitted' for non-git dirs.
   */
  commitSha?: string;
  extraExcludes?: string[];
}

export interface IndexArtifactRef {
  artifactId: string;
  kind: 'repo-index';
  repositoryId: string;
  commitSha: string;
  rootHash: string;
  /** sha256 over the serialized index — integrity check for storage. */
  contentSha256: string;
}

export interface IndexJobResult {
  index: RepoIndex;
  artifact: IndexArtifactRef;
}

export interface RepositoryIndexer {
  resolveHead(rootPath: string): string | undefined;
  run(job: IndexJobRequest): Promise<IndexJobResult>;
}

function resolveHead(rootPath: string): string | undefined {
  try {
    return execFileSync('git', ['-C', rootPath, 'rev-parse', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return undefined;
  }
}

/**
 * Indexing job runner. Currently indexes a local checkout directly; remote
 * snapshot acquisition (clone at pinned SHA -> object storage) plugs in behind
 * the same request shape in a later phase.
 */
export function createRepositoryIndexer(): RepositoryIndexer {
  return {
    resolveHead,

    async run(job) {
      const options: IndexRepositoryOptions = {
        repositoryId: job.repositoryId,
        commitSha: job.commitSha ?? resolveHead(job.rootPath) ?? 'uncommitted',
        extraExcludes: job.extraExcludes,
      };
      const index = await indexRepository(job.rootPath, options);
      const serialized = JSON.stringify(index);
      const { createHash } = await import('node:crypto');
      const contentSha256 = createHash('sha256')
        .update(serialized)
        .digest('hex');
      return {
        index,
        artifact: {
          artifactId: createId(ID_PREFIXES.artifact),
          kind: 'repo-index',
          repositoryId: job.repositoryId,
          commitSha: index.commitSha,
          rootHash: index.rootHash,
          contentSha256,
        },
      };
    },
  };
}
