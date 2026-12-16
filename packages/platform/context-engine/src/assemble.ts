import {
  createGraphIndex,
  dependenciesOf,
  dependentsOf,
  fileNodeId,
  type GraphIndex,
} from '@ai-toolkit/platform-architecture-graph';
import type { ArchitectureGraph } from '@ai-toolkit/platform-architecture-graph';
import type { RepoIndex, SymbolEntry } from '@ai-toolkit/platform-repo-index';
import { CONTEXT_PACK_SCHEMA_VERSION } from './types';
import type {
  AssembleContextOptions,
  ContextItem,
  ContextPack,
  TrustClass,
} from './types';

const DEFAULT_MAX_ITEMS = 50;

function trustFor(completeness?: string): TrustClass {
  if (completeness === 'semantic') return 'verified-extraction';
  if (completeness === 'syntax') return 'syntax-only';
  return 'inferred';
}

/** Identifier-ish tokens from the objective (camelCase, snake_case, paths). */
function extractTerms(text: string): string[] {
  const terms = new Set<string>();
  for (const m of text.matchAll(/[A-Za-z_][A-Za-z0-9_./-]{2,}/g)) {
    const t = m[0];
    if (
      t.includes('/') ||
      t.includes('.') ||
      t.includes('_') ||
      /[A-Z]/.test(t)
    ) {
      terms.add(t);
    }
  }
  return [...terms];
}

function symbolItem(
  symbol: SymbolEntry,
  index: RepoIndex,
  reason: string,
): ContextItem {
  const file = index.files.find(f => f.path === symbol.path);
  return {
    kind: 'symbol',
    path: symbol.path,
    symbolName: symbol.name,
    startLine: symbol.startLine,
    endLine: symbol.endLine,
    contentHash: file?.sha256,
    retrievalReason: reason,
    trust: trustFor(symbol.provenance.completeness),
    provenance: {
      extractor: symbol.provenance.extractor,
      parser: symbol.provenance.parser,
      completeness: symbol.provenance.completeness,
      revision: index.commitSha,
      sourcePath: symbol.path,
    },
  };
}

function fileItem(
  path: string,
  index: RepoIndex,
  reason: string,
  kind: ContextItem['kind'] = 'file',
): ContextItem {
  const file = index.files.find(f => f.path === path);
  return {
    kind,
    path,
    contentHash: file?.sha256,
    retrievalReason: reason,
    trust: file?.generated ? 'inferred' : 'verified-extraction',
    provenance: {
      extractor: 'repo-index',
      parser: 'none',
      revision: index.commitSha,
      sourcePath: path,
    },
  };
}

function dedupe(items: ContextItem[]): ContextItem[] {
  const seen = new Set<string>();
  return items.filter(item => {
    const key = `${item.kind}|${item.path}|${item.symbolName ?? ''}|${item.startLine ?? ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Assembles a provenance-bound context pack per
 * architecture/PLAN/architecture/04 §7. Retrieval order: exact symbol/path
 * matches, then dependency and dependent expansion, then covering tests.
 * Every item records source path, revision, content hash, retrieval reason
 * and trust class; unmatched objectives surface in `missing`.
 */
export function assembleContextPack(
  index: RepoIndex,
  graph: ArchitectureGraph,
  options: AssembleContextOptions,
): ContextPack {
  const gi: GraphIndex = createGraphIndex(graph);
  const maxItems = options.maxItems ?? DEFAULT_MAX_ITEMS;
  const items: ContextItem[] = [];
  const missing: string[] = [];
  const filePaths = new Set(index.files.map(f => f.path));
  const terms = extractTerms(
    `${options.objective} ${(options.acceptanceCriteria ?? []).join(' ')}`,
  );

  const push = (item: ContextItem): boolean => {
    if (items.length >= maxItems) return false;
    items.push(item);
    return true;
  };

  // 1. Exact symbol matches on identifier terms.
  const matchedSymbolPaths = new Set<string>();
  for (const term of terms) {
    const symbols = index.symbols.filter(
      s => s.name === term || s.name.toLowerCase() === term.toLowerCase(),
    );
    for (const symbol of symbols) {
      matchedSymbolPaths.add(symbol.path);
      push(
        symbolItem(
          symbol,
          index,
          `objective term "${term}" matched symbol ${symbol.name}`,
        ),
      );
    }
  }

  // 2. Path-like terms matching real files.
  const matchedFilePaths = new Set<string>(matchedSymbolPaths);
  for (const term of terms) {
    const cleaned = term.replace(/^[./]+|[.,;:!?)\]]+$/g, '');
    for (const path of filePaths) {
      if (
        path === cleaned ||
        path.endsWith(`/${cleaned}`) ||
        cleaned.endsWith(path)
      ) {
        matchedFilePaths.add(path);
        push(fileItem(path, index, `objective term "${term}" matched path`));
      }
    }
  }

  // 3. Dependency expansion (1 hop): imports of matched files.
  const expanded = new Set<string>();
  for (const path of matchedFilePaths) {
    const deps = dependenciesOf(gi, fileNodeId(path), 1);
    for (const depId of deps) {
      if (depId === fileNodeId(path) || expanded.has(depId)) continue;
      const node = gi.nodesById.get(depId);
      if (!node?.path || !filePaths.has(node.path)) continue;
      expanded.add(depId);
      push(fileItem(node.path, index, `import dependency of ${path}`));
    }
  }

  // 4. Dependent expansion (1 hop): who imports the matched files.
  for (const path of matchedFilePaths) {
    const dependents = dependentsOf(gi, fileNodeId(path), 1);
    for (const depId of dependents) {
      if (depId === fileNodeId(path) || expanded.has(depId)) continue;
      const node = gi.nodesById.get(depId);
      if (!node?.path || !filePaths.has(node.path)) continue;
      expanded.add(depId);
      push(fileItem(node.path, index, `dependent of ${path}`));
    }
  }

  // 5. Tests covering matched files.
  for (const path of matchedFilePaths) {
    for (const edge of gi.in.get(fileNodeId(path)) ?? []) {
      if (edge.kind !== 'tests') continue;
      const testNode = gi.nodesById.get(edge.from);
      if (testNode?.path) {
        push(fileItem(testNode.path, index, `test covering ${path}`, 'test'));
      }
    }
  }

  if (items.length === 0) {
    missing.push(
      `No symbols, paths, or dependency evidence matched the objective in revision ${index.commitSha}`,
    );
  }

  return {
    schemaVersion: CONTEXT_PACK_SCHEMA_VERSION,
    objective: options.objective,
    repositoryId: index.repositoryId,
    commitSha: index.commitSha,
    rootHash: index.rootHash,
    items: dedupe(items),
    missing,
    assembledAt: new Date().toISOString(),
  };
}
