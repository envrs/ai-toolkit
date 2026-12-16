import { describe, expect, it } from 'vitest';
import type { RepoIndex } from '@ai-toolkit/platform-repo-index';
import { buildArchitectureGraph } from '@ai-toolkit/platform-architecture-graph';
import { assembleContextPack } from './index';

const index: RepoIndex = {
  schemaVersion: '1.0',
  repositoryId: 'repo1',
  commitSha: 'abc123',
  rootHash: 'roothash',
  indexedAt: '2026-12-16T00:00:00Z',
  files: [
    {
      path: 'src/http/correlation.ts',
      language: 'typescript',
      sizeBytes: 1,
      sha256: 'h1',
      generated: false,
      vendor: false,
    },
    {
      path: 'src/http/server.ts',
      language: 'typescript',
      sizeBytes: 1,
      sha256: 'h2',
      generated: false,
      vendor: false,
    },
    {
      path: 'src/http/correlation.test.ts',
      language: 'typescript',
      sizeBytes: 1,
      sha256: 'h3',
      generated: false,
      vendor: false,
    },
    {
      path: 'src/util/log.ts',
      language: 'typescript',
      sizeBytes: 1,
      sha256: 'h4',
      generated: false,
      vendor: false,
    },
  ],
  symbols: [
    {
      id: 'src/http/correlation.ts#1#readCorrelationId',
      name: 'readCorrelationId',
      kind: 'function',
      path: 'src/http/correlation.ts',
      startLine: 1,
      endLine: 3,
      exported: true,
      provenance: {
        extractor: 'repo-index',
        parser: 'tsc',
        completeness: 'semantic',
        sourcePath: 'src/http/correlation.ts',
        revision: 'abc123',
      },
    },
  ],
  imports: [
    {
      fromPath: 'src/http/server.ts',
      specifier: './correlation',
      toPath: 'src/http/correlation.ts',
      kind: 'import',
      line: 1,
      provenance: {
        extractor: 'repo-index',
        parser: 'tsc',
        completeness: 'semantic',
        sourcePath: 'src/http/server.ts',
        revision: 'abc123',
      },
    },
    {
      fromPath: 'src/http/correlation.ts',
      specifier: '../util/log',
      toPath: 'src/util/log.ts',
      kind: 'import',
      line: 2,
      provenance: {
        extractor: 'repo-index',
        parser: 'tsc',
        completeness: 'semantic',
        sourcePath: 'src/http/correlation.ts',
        revision: 'abc123',
      },
    },
  ],
  packages: [],
  tests: [
    {
      path: 'src/http/correlation.test.ts',
      language: 'typescript',
      subjectPath: 'src/http/correlation.ts',
    },
  ],
  stats: {
    fileCount: 4,
    symbolCount: 1,
    importCount: 2,
    packageCount: 0,
    testCount: 1,
    excludedCount: 0,
    byLanguage: {},
  },
};

describe('assembleContextPack', () => {
  const graph = buildArchitectureGraph(index);

  it('returns symbol, dependency, and test evidence with provenance', () => {
    const pack = assembleContextPack(index, graph, {
      objective: 'Fix readCorrelationId header propagation',
    });
    expect(pack.commitSha).toBe('abc123');
    const paths = pack.items.map(i => i.path);
    expect(paths).toContain('src/http/correlation.ts');
    expect(paths).toContain('src/util/log.ts'); // dependency of correlation.ts
    expect(paths).toContain('src/http/server.ts'); // dependent of correlation.ts
    expect(paths).toContain('src/http/correlation.test.ts'); // covering test

    const symbol = pack.items.find(i => i.symbolName === 'readCorrelationId');
    expect(symbol?.trust).toBe('verified-extraction');
    expect(symbol?.provenance.revision).toBe('abc123');
    expect(symbol?.retrievalReason).toContain('readCorrelationId');
    expect(pack.missing).toHaveLength(0);
  });

  it('reports missing evidence instead of guessing', () => {
    const pack = assembleContextPack(index, graph, {
      objective: 'Rewrite the kubernetes deployment manifests',
    });
    expect(pack.items).toHaveLength(0);
    expect(pack.missing.length).toBeGreaterThan(0);
  });
});
