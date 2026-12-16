import type { Provenance } from '@ai-toolkit/platform-repo-index';

export const ARCHITECTURE_GRAPH_SCHEMA_VERSION = '1.0' as const;

export type GraphNodeKind =
  | 'repository'
  | 'revision'
  | 'package'
  | 'directory'
  | 'file'
  | 'symbol'
  | 'api'
  | 'interface'
  | 'test'
  | 'documentation'
  | 'workflow'
  | 'external_dependency';

export type GraphEdgeKind =
  | 'contains'
  | 'imports'
  | 'exports'
  | 'calls'
  | 'implements'
  | 'extends'
  | 'references'
  | 'tests'
  | 'documents'
  | 'depends_on'
  | 'generated_from';

/**
 * Relationship basis. Static edges come from AST/syntax extraction;
 * 'observed' edges require runtime data; 'inferred'/'documented' must never
 * be presented as verified extraction facts.
 */
export type EdgeBasis = 'static' | 'observed' | 'inferred' | 'documented';

export interface GraphNode {
  id: string;
  kind: GraphNodeKind;
  label: string;
  /** Repo-relative posix path for file/symbol/test/directory/package nodes. */
  path?: string;
  revision: string;
  metadata?: Record<string, unknown>;
}

export interface GraphEdge {
  id: string;
  from: string;
  to: string;
  kind: GraphEdgeKind;
  basis: EdgeBasis;
  provenance: {
    extractor: string;
    sourcePath?: string;
    sourceLocation?: string;
    revision: string;
    confidence: 'high' | 'medium' | 'low';
    observedAt: string;
  };
}

export interface ArchitectureGraph {
  schemaVersion: string;
  repositoryId: string;
  revision: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
}
