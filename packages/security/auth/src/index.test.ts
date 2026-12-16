import { describe, expect, it, vi } from 'vitest';
import { createAuthEngine, createAuthManager } from './index';

describe('createAuthManager', () => {
  it('authenticates registered providers and denies unknown ones', async () => {
    const manager = createAuthManager();
    const provider = {
      id: 'oidc',
      type: 'oidc',
      authenticate: vi.fn(async () => true),
    };
    manager.registerProvider(provider);

    expect(manager.listProviders()).toEqual([provider]);
    await expect(manager.authenticate('oidc')).resolves.toBe(true);
    await expect(manager.authenticate('missing')).resolves.toBe(false);
    expect(provider.authenticate).toHaveBeenCalledTimes(1);
  });

  it('returns false when a provider rejects or throws', async () => {
    const manager = createAuthManager();
    manager.registerProvider({
      id: 'denied',
      type: 'token',
      authenticate: async () => false,
    });
    manager.registerProvider({
      id: 'broken',
      type: 'token',
      authenticate: async () => {
        throw new Error('network down');
      },
    });

    await expect(manager.authenticate('denied')).resolves.toBe(false);
    await expect(manager.authenticate('broken')).resolves.toBe(false);
  });

  it('rejects duplicate provider ids and empty ids', () => {
    const manager = createAuthManager();
    const provider = {
      id: 'p',
      type: 'token',
      authenticate: async () => true,
    };
    manager.registerProvider(provider);
    expect(() => manager.registerProvider(provider)).toThrow(
      /already registered/,
    );
    expect(() => manager.registerProvider({ ...provider, id: '' })).toThrow(
      /non-empty/,
    );
  });
});

describe('createAuthEngine', () => {
  it('delegates to the manager owning the provider and fails closed', async () => {
    const engine = createAuthEngine();
    expect(await engine.authenticate('oidc')).toBe(false);

    const first = createAuthManager();
    const second = createAuthManager();
    second.registerProvider({
      id: 'oidc',
      type: 'oidc',
      authenticate: async () => true,
    });
    engine.registerManager('first', first);
    engine.registerManager('second', second);

    expect(engine.getManager('second')).toBe(second);
    await expect(engine.authenticate('oidc')).resolves.toBe(true);
    await expect(engine.authenticate('missing')).resolves.toBe(false);
  });

  it('does not authenticate when the owning manager denies', async () => {
    const engine = createAuthEngine();
    const denying = createAuthManager();
    denying.registerProvider({
      id: 'oidc',
      type: 'oidc',
      authenticate: async () => false,
    });
    const permissive = createAuthManager();
    permissive.registerProvider({
      id: 'oidc',
      type: 'oidc',
      authenticate: async () => true,
    });
    engine.registerManager('deny', denying);
    engine.registerManager('allow', permissive);

    await expect(engine.authenticate('oidc')).resolves.toBe(false);
    expect(() => engine.registerManager('', denying)).toThrow(/non-empty/);
  });
});
