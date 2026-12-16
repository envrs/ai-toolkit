import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createRepositoryIndexer } from './indexer';

let root: string;

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'repo-indexer-'));
  mkdirSync(join(root, 'src'), { recursive: true });
  writeFileSync(join(root, 'src', 'main.ts'), 'export function main() {}\n');
});

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('repository indexer', () => {
  it('indexes a local checkout bound to uncommitted revision', async () => {
    const indexer = createRepositoryIndexer();
    const result = await indexer.run({
      repositoryId: 'repo_x',
      rootPath: root,
    });
    expect(result.index.repositoryId).toBe('repo_x');
    expect(result.index.commitSha).toBe('uncommitted');
    expect(result.index.files.map(f => f.path)).toContain('src/main.ts');
    expect(result.artifact.kind).toBe('repo-index');
    expect(result.artifact.contentSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(result.artifact.commitSha).toBe(result.index.commitSha);
  });
});
