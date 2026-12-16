import type { ArchitectureGraph, GraphEdge, GraphNode } from './types';
import { fileNodeId, packageNodeId, symbolNodeId } from './build';

export interface GraphIndex {
  graph: ArchitectureGraph;
  nodesById: Map<string, GraphNode>;
  /** from -> edges */
  out: Map<string, GraphEdge[]>;
  /** to -> edges */
  in: Map<string, GraphEdge[]>;
}

export function createGraphIndex(graph: ArchitectureGraph): GraphIndex {
  const nodesById = new Map(graph.nodes.map(n => [n.id, n]));
  const out = new Map<string, GraphEdge[]>();
  const inMap = new Map<string, GraphEdge[]>();
  for (const e of graph.edges) {
    const o = out.get(e.from) ?? [];
    o.push(e);
    out.set(e.from, o);
    const i = inMap.get(e.to) ?? [];
    i.push(e);
    inMap.set(e.to, i);
  }
  return { graph, nodesById, out, in: inMap };
}

function edgesOf(
  map: Map<string, GraphEdge[]>,
  id: string,
  kind?: GraphEdge['kind'],
): GraphEdge[] {
  const edges = map.get(id) ?? [];
  return kind ? edges.filter(e => e.kind === kind) : edges;
}

/** Node ids a file/package path participates in. */
export function nodeIdsForPath(index: GraphIndex, path: string): string[] {
  const ids = [fileNodeId(path)];
  for (const n of index.graph.nodes) {
    if (n.path === path) ids.push(n.id);
  }
  return ids;
}

/** Files/packages this node transitively depends on (imports/depends_on), BFS. */
export function dependenciesOf(
  index: GraphIndex,
  nodeId: string,
  maxDepth = 10,
): Set<string> {
  const seen = new Set<string>([nodeId]);
  const queue: Array<{ id: string; depth: number }> = [
    { id: nodeId, depth: 0 },
  ];
  const kinds = new Set<GraphEdge['kind']>(['imports', 'depends_on']);
  while (queue.length) {
    const { id, depth } = queue.shift()!;
    if (depth >= maxDepth) continue;
    for (const e of edgesOf(index.out, id)) {
      if (!kinds.has(e.kind)) continue;
      if (!seen.has(e.to)) {
        seen.add(e.to);
        queue.push({ id: e.to, depth: depth + 1 });
      }
    }
  }
  return seen;
}

/** Nodes that transitively depend on this node (reverse imports/depends_on). */
export function dependentsOf(
  index: GraphIndex,
  nodeId: string,
  maxDepth = 10,
): Set<string> {
  const seen = new Set<string>([nodeId]);
  const queue: Array<{ id: string; depth: number }> = [
    { id: nodeId, depth: 0 },
  ];
  const kinds = new Set<GraphEdge['kind']>(['imports', 'depends_on']);
  while (queue.length) {
    const { id, depth } = queue.shift()!;
    if (depth >= maxDepth) continue;
    for (const e of edgesOf(index.in, id)) {
      if (!kinds.has(e.kind)) continue;
      if (!seen.has(e.from)) {
        seen.add(e.from);
        queue.push({ id: e.from, depth: depth + 1 });
      }
    }
  }
  return seen;
}

export function directDependencies(
  index: GraphIndex,
  nodeId: string,
): GraphEdge[] {
  return edgesOf(index.out, nodeId, 'imports').concat(
    edgesOf(index.out, nodeId, 'depends_on'),
  );
}

export function directDependents(
  index: GraphIndex,
  nodeId: string,
): GraphEdge[] {
  return edgesOf(index.in, nodeId, 'imports').concat(
    edgesOf(index.in, nodeId, 'depends_on'),
  );
}

export function symbolsNamed(index: GraphIndex, name: string): GraphNode[] {
  const lower = name.toLowerCase();
  return index.graph.nodes.filter(
    n =>
      (n.kind === 'symbol' || n.kind === 'api' || n.kind === 'interface') &&
      (n.label === name ||
        (n.metadata?.name as string | undefined) === name ||
        n.label.toLowerCase().includes(lower)),
  );
}

export function symbolById(
  index: GraphIndex,
  symbolId: string,
): GraphNode | undefined {
  return index.nodesById.get(symbolNodeId(symbolId));
}

export function packageByName(
  index: GraphIndex,
  name: string,
): GraphNode | undefined {
  return index.nodesById.get(packageNodeId(name));
}

export function testsCovering(
  index: GraphIndex,
  fileNodeOrPath: string,
): GraphNode[] {
  const fid = fileNodeOrPath.startsWith('file:')
    ? fileNodeOrPath
    : fileNodeId(fileNodeOrPath);
  return edgesOf(index.in, fid, 'tests')
    .map(e => index.nodesById.get(e.from))
    .filter((n): n is GraphNode => n !== undefined);
}

export function filesUnderPackage(
  index: GraphIndex,
  packageName: string,
): GraphNode[] {
  const pid = packageNodeId(packageName);
  return edgesOf(index.out, pid, 'contains')
    .map(e => index.nodesById.get(e.to))
    .filter((n): n is GraphNode => n !== undefined && n.kind !== 'symbol');
}
