import { describe, expect, it } from 'vitest';
import { createSecretsEngine, createSecretsManager } from './index';

describe('createSecretsManager', () => {
  it('stores and retrieves secrets', async () => {
    const manager = createSecretsManager();
    await manager.store({
      id: 'db',
      key: 'super-secret',
      encrypted: false,
      rotated: false,
    });

    await expect(manager.retrieve('db')).resolves.toEqual({
      id: 'db',
      key: 'super-secret',
      encrypted: false,
      rotated: false,
    });
    await expect(manager.retrieve('missing')).resolves.toBeUndefined();
  });

  it('applies encrypt/decrypt hooks at the boundary', async () => {
    const manager = createSecretsManager({
      encrypt: key => `enc(${key})`,
      decrypt: key => key.slice(4, -1),
    });
    await manager.store({
      id: 'api',
      key: 'token',
      encrypted: false,
      rotated: false,
    });

    const retrieved = await manager.retrieve('api');
    expect(retrieved).toMatchObject({ key: 'token', encrypted: true });
    await expect(manager.list()).resolves.toEqual([
      { id: 'api', key: 'token', encrypted: true, rotated: false },
    ]);
  });

  it('rotates existing secrets and fails for missing ones', async () => {
    const manager = createSecretsManager({
      generateKey: (id, generation) => `${id}:${generation}`,
    });
    await manager.store({
      id: 'api',
      key: 'v0',
      encrypted: false,
      rotated: false,
    });

    await manager.rotate('api');
    expect(await manager.retrieve('api')).toMatchObject({
      key: 'api:1',
      rotated: true,
    });
    await manager.rotate('api');
    expect(await manager.retrieve('api')).toMatchObject({
      key: 'api:2',
      rotated: true,
    });
    await expect(manager.rotate('missing')).rejects.toThrow(/not found/);
  });

  it('validates secret fields and removes entries', async () => {
    const manager = createSecretsManager();
    await expect(
      manager.store({ id: '', key: 'k', encrypted: false, rotated: false }),
    ).rejects.toThrow(/non-empty/);
    await expect(
      manager.store({ id: 'x', key: '', encrypted: false, rotated: false }),
    ).rejects.toThrow(/non-empty/);

    await manager.store({
      id: 'x',
      key: 'k',
      encrypted: false,
      rotated: false,
    });
    await expect(manager.remove('x')).resolves.toBe(true);
    await expect(manager.remove('x')).resolves.toBe(false);
  });
});

describe('createSecretsEngine', () => {
  it('routes store calls to the first registered manager', async () => {
    const engine = createSecretsEngine();
    const manager = createSecretsManager();
    engine.registerManager('vault', manager);
    expect(engine.getManager('vault')).toBe(manager);

    await engine.store({
      id: 's',
      key: 'k',
      encrypted: false,
      rotated: false,
    });
    await expect(manager.retrieve('s')).resolves.toMatchObject({ key: 'k' });
    expect(() => engine.registerManager('', manager)).toThrow(/non-empty/);
  });
});
