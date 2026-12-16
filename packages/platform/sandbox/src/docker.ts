import { execFile } from 'node:child_process';
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { createGitWorktreeBackend } from './git-worktree';
import type {
  CandidateIdentity,
  CommandOptions,
  CommandResult,
  WorkspaceBackend,
  WorkspacePort,
  WorkspaceSpec,
} from './types';

const MAX_OUTPUT = 1024 * 1024;
const DEFAULT_IMAGE = 'alpine:3.20';

function dockerRun(
  args: string[],
  timeoutMs: number,
): Promise<{
  stdout: string;
  stderr: string;
  code: number;
  timedOut: boolean;
}> {
  return new Promise(resolvePromise => {
    execFile(
      'docker',
      args,
      { timeout: timeoutMs, maxBuffer: MAX_OUTPUT * 2 },
      (error, stdout, stderr) => {
        const timedOut =
          error !== null &&
          (error as NodeJS.ErrnoException & { killed?: boolean }).killed ===
            true;
        resolvePromise({
          stdout: String(stdout).slice(0, MAX_OUTPUT),
          stderr: String(stderr).slice(0, MAX_OUTPUT),
          code: typeof error?.code === 'number' ? error.code : error ? 1 : 0,
          timedOut,
        });
      },
    );
  });
}

/**
 * Container backend (decision D3): the workspace is still a git worktree on
 * the host (so diff/tree hashing is exact), but every command executes inside
 * an ephemeral container with only the workspace mounted — no host creds,
 * network deny-by-default, read-only root where the image allows.
 *
 * File reads/writes go through the host mount (same bytes the container sees).
 * Git metadata operations (add/write-tree/diff) run locally because they only
 * touch `.git` metadata, never execute repo code.
 */
export function createContainerBackend(
  options: {
    image?: string;
    workspacesDir?: string;
    network?: 'none' | 'bridge';
    memoryMb?: number;
    cpus?: number;
  } = {},
): WorkspaceBackend {
  const image = options.image ?? DEFAULT_IMAGE;
  const network = options.network ?? 'none';
  const memoryMb = options.memoryMb ?? 512;
  const cpus = options.cpus ?? 1;
  const inner = createGitWorktreeBackend({
    workspacesDir: options.workspacesDir,
  });

  return {
    async create(spec: WorkspaceSpec): Promise<WorkspacePort> {
      const host = await inner.create(spec);
      const containerName = `aitk-ws-${spec.workspaceId}`.replace(
        /[^a-zA-Z0-9_.-]/g,
        '-',
      );

      const execInContainer = async (
        command: string,
        opts: CommandOptions = {},
      ): Promise<CommandResult> => {
        const started = Date.now();
        const timeoutMs = opts.timeoutMs ?? 120_000;
        const cwd = opts.cwd ?? '/workspace';
        const envArgs = Object.entries(opts.env ?? {}).flatMap(([k, v]) => [
          '-e',
          `${k}=${v}`,
        ]);
        const res = await dockerRun(
          [
            'run',
            '--rm',
            '--name',
            `${containerName}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
            '--network',
            network,
            '--memory',
            `${memoryMb}m`,
            '--cpus',
            String(cpus),
            '--read-only',
            '--tmpfs',
            '/tmp',
            '-v',
            `${host.root}:/workspace`,
            '-w',
            cwd,
            ...envArgs,
            image,
            'sh',
            '-c',
            command,
          ],
          timeoutMs,
        );
        return {
          exitCode: res.code,
          stdout: res.stdout,
          stderr: res.stderr,
          durationMs: Date.now() - started,
          timedOut: res.timedOut,
        };
      };

      const port: WorkspacePort = {
        backend: 'container',
        root: host.root,

        exec: execInContainer,
        readFile: path => host.readFile(path),
        writeFile: (path, content) => host.writeFile(path, content),
        listDir: path => host.listDir(path),
        applyPatch: patch => host.applyPatch(patch),

        async candidateIdentity(): Promise<CandidateIdentity> {
          const id = await host.candidateIdentity();
          return {
            ...id,
            patchSha256: createHash('sha256').update(id.patch).digest('hex'),
          };
        },

        async destroy() {
          // Best-effort container cleanup, then remove the worktree.
          await dockerRun(['rm', '-f', containerName], 10_000).catch(
            () => undefined,
          );
          await host.destroy();
        },
      };
      return port;
    },
  };
}
