import { describe, expect, it } from 'vitest';
import { createIsolationEngine, createIsolationManager } from './index';

describe('createIsolationManager', () => {
  it('creates isolated boundaries and reports isolation state', async () => {
    const manager = createIsolationManager();
    await manager.createBoundary({
      id: 'b1',
      resource: 'sandbox',
      tenant: 'acme',
      isolated: true,
    });

    await expect(manager.checkIsolation('b1')).resolves.toBe(true);
    await expect(manager.enforce('b1')).resolves.toBeUndefined();
    expect(manager.getBoundary('b1')).toEqual({
      id: 'b1',
      resource: 'sandbox',
      tenant: 'acme',
      isolated: true,
    });
    expect(manager.listBoundaries()).toHaveLength(1);
  });

  it('refuses to enforce non-isolated boundaries', async () => {
    const manager = createIsolationManager();
    await manager.createBoundary({
      id: 'b2',
      resource: 'network',
      tenant: 'acme',
      isolated: false,
    });

    await expect(manager.checkIsolation('b2')).resolves.toBe(false);
    await expect(manager.enforce('b2')).rejects.toThrow(/not isolated/);
  });

  it('validates boundaries and missing ids', async () => {
    const manager = createIsolationManager();
    await expect(
      manager.createBoundary({
        id: '',
        resource: 'r',
        tenant: 't',
        isolated: true,
      }),
    ).rejects.toThrow(/non-empty/);
    await expect(
      manager.createBoundary({
        id: 'b',
        resource: '',
        tenant: 't',
        isolated: true,
      }),
    ).rejects.toThrow(/non-empty/);
    await expect(manager.enforce('missing')).rejects.toThrow(/not found/);
    await expect(manager.checkIsolation('missing')).resolves.toBe(false);

    await manager.createBoundary({
      id: 'b',
      resource: 'r',
      tenant: 't',
      isolated: true,
    });
    await expect(
      manager.createBoundary({
        id: 'b',
        resource: 'r',
        tenant: 't',
        isolated: true,
      }),
    ).rejects.toThrow(/already exists/);
    await expect(manager.removeBoundary('b')).resolves.toBe(true);
    await expect(manager.removeBoundary('b')).resolves.toBe(false);
  });
});

describe('createIsolationEngine', () => {
  it('routes boundary creation to the first registered manager', async () => {
    const engine = createIsolationEngine();
    const manager = createIsolationManager();
    engine.registerManager('primary', manager);
    expect(engine.getManager('primary')).toBe(manager);

    await engine.createBoundary({
      id: 'b1',
      resource: 'sandbox',
      tenant: 'acme',
      isolated: true,
    });
    expect(manager.getBoundary('b1')).toBeDefined();
    expect(() => engine.registerManager('', manager)).toThrow(/non-empty/);
  });
});
