import { describe, expect, it, vi } from 'vitest';
import {
  StorageError,
  createMemoryStorageAdapter,
  createStorageManager,
} from './index';

describe('createMemoryStorageAdapter', () => {
  it('saves, loads, lists, and deletes byte values with defensive copies', async () => {
    const adapter = createMemoryStorageAdapter();
    await expect(adapter.load('a')).rejects.toThrow(/not initialized/);
    await adapter.initialize();

    const value = new Uint8Array([1, 2, 3]);
    await adapter.save('users/a', value);
    await adapter.save('users/b', new Uint8Array([4]));
    await adapter.save('other', new Uint8Array([5]));
    value[0] = 99;

    const loaded = await adapter.load('users/a');
    expect([...loaded!]).toEqual([1, 2, 3]);
    loaded![0] = 42;
    expect([...(await adapter.load('users/a'))!]).toEqual([1, 2, 3]);
    expect(await adapter.list()).toEqual(['other', 'users/a', 'users/b']);
    expect(await adapter.list('users/')).toEqual(['users/a', 'users/b']);

    await adapter.delete('other');
    expect(await adapter.load('other')).toBeUndefined();
  });

  it('validates operations and rejects use after close', async () => {
    const adapter = createMemoryStorageAdapter();
    await adapter.initialize();
    await expect(adapter.save('', new Uint8Array())).rejects.toThrow(
      StorageError,
    );
    await expect(
      adapter.save('a', 'not-bytes' as unknown as Uint8Array),
    ).rejects.toThrow(StorageError);
    await adapter.close();
    await expect(adapter.list()).rejects.toThrow(StorageError);
    await expect(adapter.initialize()).rejects.toThrow(StorageError);
  });
});

describe('createStorageManager', () => {
  it('creates and registers the built-in memory adapter', async () => {
    const manager = createStorageManager();
    expect(manager.getAdapter('memory')).toBeUndefined();
    const adapter = await manager.createAdapter({ type: 'memory' });
    expect(adapter.type).toBe('memory');
    expect(manager.getAdapter('memory')).toBe(adapter);
    expect(manager.listAdapters()).toEqual([adapter]);
    await adapter.save('k', new Uint8Array([1]));
    expect(await adapter.list()).toEqual(['k']);
  });

  it('fails closed for unsupported storage types instead of returning a no-op', async () => {
    const manager = createStorageManager();
    await expect(
      manager.createAdapter({ type: 'postgresql' }),
    ).rejects.toBeInstanceOf(StorageError);
    expect(manager.listAdapters()).toEqual([]);
  });

  it('uses custom factories and only registers after initialize succeeds', async () => {
    const initialize = vi.fn(async () => {});
    const save = vi.fn(async () => {});
    const manager = createStorageManager({
      factories: {
        redis: () => ({
          type: 'redis',
          initialize,
          save,
          load: async () => undefined,
          delete: async () => {},
          list: async () => [],
          close: async () => {},
        }),
      },
    });
    const adapter = await manager.createAdapter({ type: 'redis' });
    expect(initialize).toHaveBeenCalledTimes(1);
    expect(manager.getAdapter('redis')).toBe(adapter);
    await adapter.save('k', new Uint8Array([1]));
    expect(save).toHaveBeenCalled();

    const broken = createStorageManager({
      factories: {
        s3: () => ({
          type: 's3',
          initialize: async () => {
            throw new Error('credentials missing');
          },
          save: async () => {},
          load: async () => undefined,
          delete: async () => {},
          list: async () => [],
          close: async () => {},
        }),
      },
    });
    await expect(broken.createAdapter({ type: 's3' })).rejects.toThrow(
      'credentials missing',
    );
    expect(broken.getAdapter('s3')).toBeUndefined();
  });
});
