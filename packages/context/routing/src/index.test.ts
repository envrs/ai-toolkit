import { describe, expect, it } from 'vitest';
import {
  RoutingError,
  createContextRouter,
  createRoutingEngine,
} from './index';

describe('createRoutingEngine', () => {
  it('evaluates rules by priority and uses fallback', () => {
    const engine = createRoutingEngine();
    const router = engine.createRouter('main', [
      {
        match: context => context.long === true,
        priority: 1,
        routeTo: 'large-model',
      },
      {
        match: context => context.long === true && context.fast === true,
        priority: 5,
        routeTo: 'fast-large-model',
      },
    ]);
    expect(engine.getRouter('main')).toBe(router);
    expect(engine.listRouters()).toEqual([router]);

    expect(router.route({ long: true })).toBe('large-model');
    expect(router.route({ long: true, fast: true })).toBe('fast-large-model');
    expect(router.route({ long: false })).toBe('');

    router.setFallback('default-model');
    expect(router.route({ long: false })).toBe('default-model');
    expect(router.getRoute().fallbackRoute).toBe('default-model');
  });

  it('routes across registered routers and adds rules dynamically', () => {
    const engine = createRoutingEngine();
    const first = engine.createRouter('first');
    first.setFallback('first-default');
    const second = engine.createRouter('second');
    second.addRule({
      match: context => context.tenant === 'acme',
      priority: 1,
      routeTo: 'acme-model',
    });

    expect(engine.route({ tenant: 'acme' })).toBe('first-default');
    first.addRule({
      match: context => context.tenant === 'beta',
      priority: 10,
      routeTo: 'beta-model',
    });
    expect(engine.route({ tenant: 'beta' })).toBe('beta-model');
    expect(first.getRoute().rules.map(rule => rule.routeTo)).toEqual([
      'beta-model',
    ]);
  });

  it('rejects duplicate ids, missing routers, and invalid rules', () => {
    const engine = createRoutingEngine();
    engine.createRouter('main');
    expect(() => engine.createRouter('main')).toThrow(RoutingError);
    expect(() => engine.createRouter('')).toThrow(RoutingError);

    const router = createContextRouter('r');
    expect(() =>
      router.addRule({
        match: () => true,
        priority: Number.NaN,
        routeTo: 'x',
      }),
    ).toThrow(RoutingError);
    expect(() =>
      router.addRule({
        match: () => true,
        priority: 1,
        routeTo: '',
      }),
    ).toThrow(RoutingError);
    expect(() => router.setFallback(1 as unknown as string)).toThrow(
      RoutingError,
    );
    expect(() => router.route(null as never)).toThrow(RoutingError);
  });
});
