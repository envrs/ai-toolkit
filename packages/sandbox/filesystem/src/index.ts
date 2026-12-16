export type VirtualFile = {
  readonly path: string;
  readonly content: string;
  readonly permissions: string;
};

export interface VirtualFileSystem {
  readFile(path: string): Promise<string | undefined>;
  writeFile(path: string, content: string): Promise<void>;
  deleteFile(path: string): Promise<void>;
  listFiles(prefix: string): Promise<readonly VirtualFile[]>;
}

export interface SandboxFS {
  mount(root: string): VirtualFileSystem;
  unmount(root: string): boolean;
  getFS(root: string): VirtualFileSystem | undefined;
  listMounts(): readonly string[];
}

export class VirtualFileSystemError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AI_VirtualFileSystemError';
  }
}

function normalizePath(input: string): string {
  if (typeof input !== 'string' || input.length === 0) {
    throw new VirtualFileSystemError('Path must be non-empty.');
  }
  const parts: string[] = [];
  for (const part of input.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') {
      if (parts.length === 0) {
        throw new VirtualFileSystemError(
          `Path "${input}" escapes the sandbox root.`,
        );
      }
      parts.pop();
      continue;
    }
    parts.push(part);
  }
  return `/${parts.join('/')}`;
}

export function createVirtualFileSystem(): VirtualFileSystem {
  const files = new Map<string, VirtualFile>();

  return {
    async readFile(path) {
      return files.get(normalizePath(path))?.content;
    },

    async writeFile(path, content) {
      const normalized = normalizePath(path);
      if (normalized === '/') {
        throw new VirtualFileSystemError('Cannot write to the root directory.');
      }
      if (typeof content !== 'string') {
        throw new VirtualFileSystemError('File content must be a string.');
      }
      files.set(normalized, {
        path: normalized,
        content,
        permissions: 'rw-r--r--',
      });
    },

    async deleteFile(path) {
      files.delete(normalizePath(path));
    },

    async listFiles(prefix) {
      const normalizedPrefix = normalizePath(prefix);
      const base =
        normalizedPrefix === '/'
          ? '/'
          : `${normalizedPrefix.replace(/\/$/, '')}/`;
      return [...files.values()]
        .filter(file => file.path.startsWith(base))
        .sort((a, b) => a.path.localeCompare(b.path))
        .map(file => ({ ...file }));
    },
  };
}

export function createSandboxFS(): SandboxFS {
  const mounts = new Map<string, VirtualFileSystem>();

  return {
    mount(root) {
      const normalized = normalizePath(root);
      if (mounts.has(normalized)) {
        throw new VirtualFileSystemError(
          `Path "${normalized}" is already mounted.`,
        );
      }
      const fs = createVirtualFileSystem();
      mounts.set(normalized, fs);
      return fs;
    },
    unmount: root => {
      try {
        return mounts.delete(normalizePath(root));
      } catch {
        return false;
      }
    },
    getFS(root) {
      try {
        return mounts.get(normalizePath(root));
      } catch {
        return undefined;
      }
    },
    listMounts: () => [...mounts.keys()],
  };
}
