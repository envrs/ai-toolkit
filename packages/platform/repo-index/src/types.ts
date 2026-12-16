export const REPO_INDEX_SCHEMA_VERSION = '1.0' as const;

export type LanguageId =
  | 'typescript'
  | 'javascript'
  | 'tsx'
  | 'jsx'
  | 'python'
  | 'rust'
  | 'go'
  | 'markdown'
  | 'json'
  | 'yaml'
  | 'sql'
  | 'shell'
  | 'other';

/** How completely a file's symbols/references were extracted. */
export type ExtractionCompleteness = 'semantic' | 'syntax' | 'none';

export type ParserKind = 'tsc' | 'tree-sitter' | 'regex' | 'none';

export interface Provenance {
  extractor: string;
  parser: ParserKind;
  completeness: ExtractionCompleteness;
  sourcePath: string;
  revision: string;
  /** 1-based inclusive line range within sourcePath. */
  startLine?: number;
  endLine?: number;
}

export interface FileEntry {
  /** Repo-relative posix path. */
  path: string;
  language: LanguageId;
  sizeBytes: number;
  sha256: string;
  /** True for minified/bundled output. */
  generated: boolean;
  /** True for vendored/third-party trees. */
  vendor: boolean;
}

export type SymbolKind =
  | 'function'
  | 'class'
  | 'interface'
  | 'type'
  | 'enum'
  | 'variable'
  | 'module'
  | 'constant';

export interface SymbolEntry {
  id: string;
  name: string;
  kind: SymbolKind;
  path: string;
  startLine: number;
  endLine: number;
  exported: boolean;
  /** Qualified name where resolvable (e.g. ClassName.method). */
  qualifiedName?: string;
  provenance: Provenance;
}

export type ImportKind = 'import' | 'require' | 'dynamic-import' | 're-export';

export interface ImportEdge {
  fromPath: string;
  /** Raw specifier as written (e.g. './foo', 'react', 'src/bar'). */
  specifier: string;
  /** Resolved repo-relative path when the specifier maps into the repo. */
  toPath?: string;
  kind: ImportKind;
  line: number;
  provenance: Provenance;
}

export interface PackageNode {
  name: string;
  path: string;
  dependencies: string[];
  devDependencies: string[];
  provenance: Provenance;
}

export interface TestFileInfo {
  path: string;
  language: LanguageId;
  /** Best-effort mapping to the source file under test. */
  subjectPath?: string;
}

export interface RepoIndexStats {
  fileCount: number;
  symbolCount: number;
  importCount: number;
  packageCount: number;
  testCount: number;
  excludedCount: number;
  byLanguage: Partial<Record<LanguageId, number>>;
}

export interface RepoIndex {
  schemaVersion: string;
  repositoryId: string;
  /** Commit SHA the index is bound to; 'uncommitted' for dirty worktrees. */
  commitSha: string;
  /** Hash over all file content hashes — cheap change detector. */
  rootHash: string;
  indexedAt: string;
  files: FileEntry[];
  symbols: SymbolEntry[];
  imports: ImportEdge[];
  packages: PackageNode[];
  tests: TestFileInfo[];
  stats: RepoIndexStats;
}
