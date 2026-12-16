import { describe, expect, it } from 'vitest';
import type { RepoIndex } from '@ai-toolkit/platform-repo-index';
import {
  buildArchitectureGraph,
  createGraphIndex,
  dependenciesOf,
  dependentsOf,
  fileNodeId,
  symbolsNamed,
  testsCovering,
} from './index';

const index: RepoIndex = {
  schemaVersion: '1.0',
  repositoryId: 'repo1',
  commitSha: 'abc123',
  rootHash: 'x',
  indexedAt: '2026-12-16T00:00:00Z',
  files: [
    {
      path: 'src/a.ts',
      language: 'typescript',
      sizeBytes: 1,
      sha256: 'h1',
      generated: false,
      vendor: false,
    },
    {
      path: 'src/b.ts',
      language: 'typescript',
      sizeBytes: 1,
      sha256: 'h2',
      generated: false,
      vendor: false,
    },
    {
      path: 'src/c.ts',
      language: 'typescript',
      sizeBytes: 1,
      sha256: 'h3',
      generated: false,
      vendor: false,
    },
    {
      path: 'src/a.test.ts',
      language: 'typescript',
      sizeBytes: 1,
      sha256: 'h4',
      generated: false,
      vendor: false,
    },
    {
      path: 'package.json',
      language: 'json',
      sizeBytes: 1,
      sha256: 'h5',
      generated: false,
      vendor: false,
    },
  ],
  symbols: [
    {
      id: 'src/a.ts#1#Alpha',
      name: 'Alpha',
      kind: 'class',
      path: 'src/a.ts',
      startLine: 1,
      endLine: 3,
      exported: true,
      provenance: {
        extractor: 'repo-index',
        parser: 'tsc',
        completeness: 'semantic',
        sourcePath: 'src/a.ts',
        revision: 'abc123',
      },
    },
  ],
  imports: [
    {
      fromPath: 'src/a.ts',
      specifier: './b',
      toPath: 'src/b.ts',
      kind: 'import',
      line: 1,
      provenance: {
        extractor: 'repo-index',
        parser: 'tsc',
        completeness: 'semantic',
        sourcePath: 'src/a.ts',
        revision: 'abc123',
      },
    },
    {
      fromPath: 'src/b.ts',
      specifier: './c',
      toPath: 'src/c.ts',
      kind: 'import',
      line: 1,
      provenance: {
        extractor: 'repo-index',
        parser: 'tsc',
        completeness: 'semantic',
        sourcePath: 'src/b.ts',
        revision: 'abc123',
      },
    },
    {
      fromPath: 'src/c.ts',
      specifier: 'react',
      toPath: undefined,
      kind: 'import',
      line: 1,
      provenance: {
        extractor: 'repo-index',
        parser: 'tsc',
        completeness: 'semantic',
        sourcePath: 'src/c.ts',
        revision: 'abc123',
      },
    },
  ],
  packages: [
    {
      name: 'svc',
      path: '',
      dependencies: ['react'],
      devDependencies: [],
      provenance: {
        extractor: 'repo-index',
        parser: 'none',
        completeness: 'syntax',
        sourcePath: 'package.json',
        revision: 'scan',
      },
    },
  ],
  tests: [
    { path: 'src/a.test.ts', language: 'typescript', subjectPath: 'src/a.ts' },
  ],
  stats: {
    fileCount: 5,
    symbolCount: 1,
    importCount: 3,
    packageCount: 1,
    testCount: 1,
    excludedCount: 0,
    byLanguage: {},
  },
};

describe('architecture graph', () => {
  const graph = buildArchitectureGraph(index);
  const gi = createGraphIndex(graph);

  it('contains nodes and provenance-carrying edges', () => {
    expect(graph.nodes.some(n => n.id === fileNodeId('src/a.ts'))).toBe(true);
    expect(
      graph.nodes.some(
        n => n.kind === 'external_dependency' && n.label === 'react',
      ),
    ).toBe(true);
    const imp = graph.edges.find(
      e => e.kind === 'imports' && e.from === fileNodeId('src/a.ts'),
    );
    expect(imp?.to).toBe(fileNodeId('src/b.ts'));
    expect(imp?.provenance.revision).toBe('abc123');
    expect(imp?.provenance.sourceLocation).toBe('src/a.ts:1');
  });

  it('resolves transitive dependencies and dependents', () => {
    const deps = dependenciesOf(gi, fileNodeId('src/a.ts'));
    expect(deps.has(fileNodeId('src/b.ts'))).toBe(true);
    expect(deps.has(fileNodeId('src/c.ts'))).toBe(true);
    expect(deps.has(fileNodeId('src/a.ts'))).toBe(true);

    const dependents = dependentsOf(gi, fileNodeId('src/c.ts'));
    expect(dependents.has(fileNodeId('src/a.ts'))).toBe(true);
    expect(dependents.has(fileNodeId('src/b.ts'))).toBe(true);
  });

  it('finds symbols and covering tests', () => {
    const found = symbolsNamed(gi, 'Alpha');
    expect(found).toHaveLength(1);
    expect(found[0].path).toBe('src/a.ts');
    const tests = testsCovering(gi, 'src/a.ts');
    expect(tests.map(t => t.path)).toContain('src/a.test.ts');
  });
});
