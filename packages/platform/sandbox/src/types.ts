export const SANDBOX_SCHEMA_VERSION = '1.0' as const;

export interface WorkspaceSpec {
  /** Human/task-scoped id used to name the workspace. */
  workspaceId: string;
  /** Local path to the source repository (bare or normal clone). */
  repositoryPath: string;
  /** Commit SHA the workspace is materialized at. */
  baseSha: string;
  /** Optional branch name to base the workspace on instead of detached SHA. */
  baseRef?: string;
}

export interface CommandResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
  /** True when the command was killed for exceeding its timeout. */
  timedOut: boolean;
}

export interface CommandOptions {
  cwd?: string;
  timeoutMs?: number;
  env?: Record<string, string>;
  /** Max bytes of stdout/stderr retained (default 1 MiB). */
  maxOutputBytes?: number;
}

export interface FileEntry {
  path: string;
  type: 'file' | 'dir' | 'symlink';
}

/** Immutable candidate identity recomputed from the workspace. */
export interface CandidateIdentity {
  baseSha: string;
  /** `git write-tree` result — hash of the full candidate tree. */
  treeSha: string;
  /** sha256 of the unified diff vs base. */
  patchSha256: string;
  changedPaths: string[];
  patch: string;
}

/**
 * Workspace port (blueprint `05-execution-and-build-fabric` §5): one
 * disposable workspace per task/step. Agents only ever see paths inside it.
 * Implementations: git-worktree (dev), container (isolated execution).
 */
export interface WorkspacePort {
  readonly backend: 'git-worktree' | 'container';
  readonly root: string;
  exec(command: string, options?: CommandOptions): Promise<CommandResult>;
  readFile(path: string): Promise<string>;
  writeFile(path: string, content: string): Promise<void>;
  listDir(path?: string): Promise<FileEntry[]>;
  /** Applies a unified diff inside the workspace. */
  applyPatch(patch: string): Promise<void>;
  /** Recomputes candidate identity from current workspace state. */
  candidateIdentity(): Promise<CandidateIdentity>;
  destroy(): Promise<void>;
}

export interface WorkspaceBackend {
  create(spec: WorkspaceSpec): Promise<WorkspacePort>;
}
