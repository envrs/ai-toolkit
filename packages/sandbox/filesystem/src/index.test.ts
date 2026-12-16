import { describe, expect, it } from 'vitest';
import {
  VirtualFileSystemError,
  createSandboxFS,
  createVirtualFileSystem,
} from './index';

describe('createVirtualFileSystem', () => {
  it('writes, reads, lists, and deletes files', async () => {
    const fs = createVirtualFileSystem();
    await fs.writeFile('/src/index.ts', 'export {}');
    await fs.writeFile('/src/lib/util.ts', 'export const x = 1');
    await fs.writeFile('/README.md', '# hi');

    await expect(fs.readFile('/src/./index.ts')).resolves.toBe('export {}');
    await expect(fs.readFile('/missing')).resolves.toBeUndefined();

    const listed = await fs.listFiles('/src');
    expect(listed.map(file => file.path)).toEqual([
      '/src/index.ts',
      '/src/lib/util.ts',
    ]);
    expect(listed[0]).toEqual({
      path: '/src/index.ts',
      content: 'export {}',
      permissions: 'rw-r--r--',
    });
    expect((await fs.listFiles('/')).map(file => file.path)).toContain(
      '/README.md',
    );

    await fs.deleteFile('/src/index.ts');
    await expect(fs.readFile('/src/index.ts')).resolves.toBeUndefined();
  });

  it('rejects path traversal and invalid writes', async () => {
    const fs = createVirtualFileSystem();
    await expect(fs.readFile('../etc/passwd')).rejects.toBeInstanceOf(
      VirtualFileSystemError,
    );
    await expect(fs.writeFile('/a/../../b', 'x')).rejects.toThrow(/escapes/);
    await expect(fs.writeFile('/', 'x')).rejects.toThrow(
      VirtualFileSystemError,
    );
    await expect(fs.readFile('')).rejects.toThrow(VirtualFileSystemError);
  });
});

describe('createSandboxFS', () => {
  it('isolates mounted filesystems by root', async () => {
    const sandboxFs = createSandboxFS();
    const first = sandboxFs.mount('/workspace');
    const second = sandboxFs.mount('/tmp');
    await first.writeFile('/file.txt', 'one');
    await second.writeFile('/file.txt', 'two');

    await expect(first.readFile('/file.txt')).resolves.toBe('one');
    await expect(second.readFile('/file.txt')).resolves.toBe('two');
    expect(sandboxFs.getFS('/workspace')).toBe(first);
    expect(sandboxFs.listMounts()).toEqual(['/workspace', '/tmp']);
  });

  it('rejects duplicate mounts and unmounts', () => {
    const sandboxFs = createSandboxFS();
    sandboxFs.mount('/workspace');
    expect(() => sandboxFs.mount('/workspace')).toThrow(VirtualFileSystemError);
    expect(sandboxFs.unmount('/workspace')).toBe(true);
    expect(sandboxFs.unmount('/workspace')).toBe(false);
    expect(sandboxFs.getFS('/workspace')).toBeUndefined();
    expect(sandboxFs.getFS('../bad')).toBeUndefined();
  });
});
