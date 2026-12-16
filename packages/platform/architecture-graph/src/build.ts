import type { RepoIndex } from '@ai-toolkit/platform-repo-index';
import { ARCHITECTURE_GRAPH_SCHEMA_VERSION } from './types';
import type { ArchitectureGraph, GraphEdge, GraphNode } from './types';

export function fileNodeId(path: string): string {
  return `file:${path}`;
}
export function symbolNodeId(symbolId: string): string {
  return `symbol:${symbolId}`;
}
export function packageNodeId(name: string): string {
  return `package:${name}`;
}
export function extDepNodeId(name: string): string {
  return `extdep:${name}`;
}
export function testNodeId(path: string): string {
  return `test:${path}`;
}
export function revisionNodeId(sha: string): string {
  return `rev:${sha}`;
}
export function repoNodeId(id: string): string {
  return `repo:${id}`;
}

function edge(
  from: string,
  to: string,
  kind: GraphEdge['kind'],
  index: RepoIndex,
  sourcePath?: string,
  line?: number,
): GraphEdge {
  return {
    id: `${from}|${kind}|${to}`,
    from,
    to,
    kind,
    basis: 'static',
    provenance: {
      extractor: 'repo-index',
      sourcePath,
      sourceLocation: line !== undefined ? `${sourcePath}:${line}` : sourcePath,
      revision: index.commitSha,
      confidence: 'high',
      observedAt: index.indexedAt,
    },
  };
}

/** Bare-specifier package name extraction ('@scope/name/sub' -> '@scope/name'). */
function packageNameOf(specifier: string): string {
  const parts = specifier.split('/');
  return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
}

/**
 * Builds the architecture graph from a RepoIndex. Every edge carries
 * provenance (extractor, source location, revision) per the blueprint's
 * graph schema (architecture/PLAN/architecture/04 §5).
 */
export function buildArchitectureGraph(index: RepoIndex): ArchitectureGraph {
  const nodes = new Map<string, GraphNode>();
  const edges = new Map<string, GraphEdge>();
  const observedAt = index.indexedAt;

  const addNode = (node: GraphNode): void => {
    if (!nodes.has(node.id)) nodes.set(node.id, node);
  };
  const addEdge = (e: GraphEdge): void => {
    if (!edges.has(e.id)) edges.set(e.id, e);
  };

  addNode({
    id: repoNodeId(index.repositoryId),
    kind: 'repository',
    label: index.repositoryId,
    revision: index.commitSha,
  });
  addNode({
    id: revisionNodeId(index.commitSha),
    kind: 'revision',
    label: index.commitSha,
    revision: index.commitSha,
    metadata: { rootHash: index.rootHash, indexedAt: observedAt },
  });
  addEdge(
    edge(
      repoNodeId(index.repositoryId),
      revisionNodeId(index.commitSha),
      'contains',
      index,
    ),
  );

  const packagePaths = index.packages.map(p => p.path).filter(p => p !== '');
  const packageForPath = (path: string): string | undefined => {
    let best: string | undefined;
    for (const pp of packagePaths) {
      if (path === pp || path.startsWith(`${pp}/`)) {
        if (!best || pp.length > best.length) best = pp;
      }
    }
    return best;
  };

  for (const file of index.files) {
    const fid = fileNodeId(file.path);
    addNode({
      id: fid,
      kind: file.language === 'markdown' ? 'documentation' : 'file',
      label: file.path,
      path: file.path,
      revision: index.commitSha,
      metadata: {
        language: file.language,
        generated: file.generated,
        vendor: file.vendor,
      },
    });
    addEdge(edge(revisionNodeId(index.commitSha), fid, 'contains', index));

    const pkgPath = packageForPath(file.path);
    if (pkgPath !== undefined) {
      const pkg = index.packages.find(p => p.path === pkgPath);
      if (pkg) {
        addEdge(edge(packageNodeId(pkg.name), fid, 'contains', index));
      }
    }
  }

  for (const pkg of index.packages) {
    addNode({
      id: packageNodeId(pkg.name),
      kind: 'package',
      label: pkg.name,
      path: pkg.path || undefined,
      revision: index.commitSha,
      metadata: {
        dependencies: pkg.dependencies,
        devDependencies: pkg.devDependencies,
      },
    });
    for (const dep of [...pkg.dependencies, ...pkg.devDependencies]) {
      const depPkg = index.packages.find(p => p.name === dep);
      if (depPkg) {
        addEdge(
          edge(
            packageNodeId(pkg.name),
            packageNodeId(depPkg.name),
            'depends_on',
            index,
            pkg.provenance.sourcePath,
          ),
        );
      } else {
        const did = extDepNodeId(dep);
        addNode({
          id: did,
          kind: 'external_dependency',
          label: dep,
          revision: index.commitSha,
        });
        addEdge(
          edge(
            packageNodeId(pkg.name),
            did,
            'depends_on',
            index,
            pkg.provenance.sourcePath,
          ),
        );
      }
    }
  }

  for (const symbol of index.symbols) {
    const sid = symbolNodeId(symbol.id);
    addNode({
      id: sid,
      kind:
        symbol.kind === 'interface'
          ? 'interface'
          : symbol.kind === 'class' || symbol.kind === 'function'
            ? 'api'
            : 'symbol',
      label: symbol.qualifiedName ?? symbol.name,
      path: symbol.path,
      revision: index.commitSha,
      metadata: {
        name: symbol.name,
        symbolKind: symbol.kind,
        startLine: symbol.startLine,
        endLine: symbol.endLine,
        exported: symbol.exported,
        completeness: symbol.provenance.completeness,
      },
    });
    addEdge(
      edge(
        fileNodeId(symbol.path),
        sid,
        'contains',
        index,
        symbol.path,
        symbol.startLine,
      ),
    );
  }

  for (const imp of index.imports) {
    const from = fileNodeId(imp.fromPath);
    if (imp.toPath) {
      addEdge(
        edge(
          from,
          fileNodeId(imp.toPath),
          'imports',
          index,
          imp.fromPath,
          imp.line,
        ),
      );
    } else {
      const depName = packageNameOf(imp.specifier);
      const did = extDepNodeId(depName);
      addNode({
        id: did,
        kind: 'external_dependency',
        label: depName,
        revision: index.commitSha,
      });
      addEdge(edge(from, did, 'imports', index, imp.fromPath, imp.line));
    }
  }

  const filePaths = new Set(index.files.map(f => f.path));
  for (const test of index.tests) {
    const tid = testNodeId(test.path);
    addNode({
      id: tid,
      kind: 'test',
      label: test.path,
      path: test.path,
      revision: index.commitSha,
    });
    addEdge(edge(revisionNodeId(index.commitSha), tid, 'contains', index));
    if (test.subjectPath && filePaths.has(test.subjectPath)) {
      addEdge(
        edge(tid, fileNodeId(test.subjectPath), 'tests', index, test.path),
      );
    }
  }

  return {
    schemaVersion: ARCHITECTURE_GRAPH_SCHEMA_VERSION,
    repositoryId: index.repositoryId,
    revision: index.commitSha,
    nodes: [...nodes.values()],
    edges: [...edges.values()],
  };
}
