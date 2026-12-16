import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { indexesEquivalent, indexRepository, reindexPaths } from './index';

let root: string;

const FILES: Record<string, string> = {
  'package.json': JSON.stringify({
    name: 'fixture-svc',
    dependencies: { react: '^19.0.0' },
    devDependencies: { vitest: '^4.0.0' },
  }),
  'src/http/correlation.ts': `export function readCorrelationId(headers: Headers): string {
  return headers.get('x-correlation-id') ?? crypto.randomUUID();
}

export const CORRELATION_HEADER = 'x-correlation-id';
`,
  'src/http/server.ts': `import { readCorrelationId, CORRELATION_HEADER } from './correlation';
import express from 'express';

export class Server {
  start() {}
}

export interface Handler {
  (req: unknown): void;
}
`,
  'src/http/server.test.ts': `import { Server } from './server';

test('server starts', () => {});
`,
  'src/util/helpers.py': `import os
from pathlib import Path

class Helper:
    pass

def helper_fn():
    return Path(os.getcwd())
`,
  'src/core/lib.rs': `pub struct Engine;

pub fn run() {}

fn internal() {}

mod tests;
`,
  'README.md': '# fixture\n',
  '.env': 'SECRET=should-not-be-indexed',
  'node_modules/dep/index.js': 'module.exports = 1;',
  'dist/bundle.js': 'minified();',
};

function writeTree(dir: string, files: Record<string, string>): void {
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(dir, rel);
    mkdirSync(join(abs, '..'), { recursive: true });
    writeFileSync(abs, content);
  }
}

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'repo-index-'));
  writeTree(root, FILES);
  writeFileSync(join(root, '.gitignore'), 'ignored-dir/\n*.log\n');
  mkdirSync(join(root, 'ignored-dir'), { recursive: true });
  writeFileSync(join(root, 'ignored-dir/x.ts'), 'export const x = 1;');
});

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('indexRepository', () => {
  it('inventories files with languages and hashes', async () => {
    const index = await indexRepository(root, {
      commitSha: 'abc123',
      repositoryId: 'repo1',
    });
    const paths = index.files.map(f => f.path);
    expect(paths).toContain('src/http/correlation.ts');
    expect(paths).toContain('src/util/helpers.py');
    expect(paths).toContain('src/core/lib.rs');
    expect(paths).not.toContain('.env');
    expect(paths).not.toContain('node_modules/dep/index.js');
    expect(paths).not.toContain('ignored-dir/x.ts');
    expect(index.commitSha).toBe('abc123');
    expect(index.rootHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('extracts TypeScript symbols and imports semantically', async () => {
    const index = await indexRepository(root);
    const names = index.symbols.map(s => `${s.path}#${s.name}`);
    expect(names).toContain('src/http/correlation.ts#readCorrelationId');
    expect(names).toContain('src/http/correlation.ts#CORRELATION_HEADER');
    expect(names).toContain('src/http/server.ts#Server');
    expect(names).toContain('src/http/server.ts#Handler');

    const serverImport = index.imports.find(
      i =>
        i.fromPath === 'src/http/server.ts' && i.specifier === './correlation',
    );
    expect(serverImport?.toPath).toBe('src/http/correlation.ts');
    expect(serverImport?.kind).toBe('import');
    const ext = index.imports.find(i => i.specifier === 'express');
    expect(ext?.toPath).toBeUndefined();
  });

  it('extracts python and rust symbols at syntax level', async () => {
    const index = await indexRepository(root);
    const py = index.symbols
      .filter(s => s.path.endsWith('.py'))
      .map(s => s.name);
    expect(py).toEqual(expect.arrayContaining(['Helper', 'helper_fn']));
    const rs = index.symbols
      .filter(s => s.path.endsWith('.rs'))
      .map(s => s.name);
    expect(rs).toEqual(
      expect.arrayContaining(['Engine', 'run', 'internal', 'tests']),
    );
    const pyImport = index.imports.find(i => i.fromPath.endsWith('helpers.py'));
    expect(pyImport?.specifier).toBe('os');
  });

  it('builds package nodes and test map', async () => {
    const index = await indexRepository(root);
    expect(index.packages.map(p => p.name)).toContain('fixture-svc');
    const pkg = index.packages[0];
    expect(pkg.dependencies).toContain('react');
    expect(pkg.devDependencies).toContain('vitest');
    expect(index.tests.map(t => t.path)).toContain('src/http/server.test.ts');
    const test = index.tests.find(t => t.path.endsWith('server.test.ts'));
    expect(test?.subjectPath).toBe('src/http/server.ts');
  });
});

describe('reindexPaths', () => {
  it('incremental update agrees with full reindex', async () => {
    const before = await indexRepository(root);
    // Change one file and delete another.
    writeFileSync(
      join(root, 'src/http/correlation.ts'),
      `export function readCorrelationId(): string { return 'x'; }\nexport function newHelper() {}\n`,
    );
    rmSync(join(root, 'src/util/helpers.py'));
    writeFileSync(join(root, 'src/new.ts'), 'export const added = 1;\n');

    const incremental = await reindexPaths(root, before, [
      'src/http/correlation.ts',
      'src/util/helpers.py',
      'src/new.ts',
    ]);
    const full = await indexRepository(root);

    const { equivalent, differences } = indexesEquivalent(incremental, full);
    expect(differences).toEqual([]);
    expect(equivalent).toBe(true);
    expect(incremental.stats.symbolCount).toBe(full.stats.symbolCount);
  });
});
