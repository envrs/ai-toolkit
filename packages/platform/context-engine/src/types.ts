import type { ExtractionCompleteness } from '@ai-toolkit/platform-repo-index';

export const CONTEXT_PACK_SCHEMA_VERSION = '1.0' as const;

export type ContextItemKind =
  | 'symbol'
  | 'file'
  | 'import-edge'
  | 'test'
  | 'package'
  | 'documentation';

/** Trust classification — semantic extraction is verified; syntax is not. */
export type TrustClass = 'verified-extraction' | 'syntax-only' | 'inferred';

export interface ContextItem {
  kind: ContextItemKind;
  /** Repo-relative posix path the item was retrieved from. */
  path: string;
  symbolName?: string;
  startLine?: number;
  endLine?: number;
  /** sha256 of the file content at the indexed revision. */
  contentHash?: string;
  /** Why this item was included — required for evidence-backed context. */
  retrievalReason: string;
  trust: TrustClass;
  provenance: {
    extractor: string;
    parser: string;
    completeness?: ExtractionCompleteness;
    revision: string;
    sourcePath: string;
  };
}

export interface ContextPack {
  schemaVersion: string;
  objective: string;
  repositoryId: string;
  commitSha: string;
  rootHash: string;
  items: ContextItem[];
  /** Explicit unknowns — never silently omit missing evidence. */
  missing: string[];
  assembledAt: string;
}

export interface AssembleContextOptions {
  objective: string;
  acceptanceCriteria?: string[];
  /** Hard cap on returned items; expansion stops at the cap. */
  maxItems?: number;
}
