import { describe, expect, it } from 'vitest';
import { createPolicyEngine, createPolicyEngineRuntime } from './index';

describe('createPolicyEngine', () => {
  it('allows matching actions for an allow policy', () => {
    const engine = createPolicyEngine();
    const policy = {
      id: 'allow-read',
      rules: ['docs:read', 'tools:*'],
      effect: 'allow' as const,
    };

    expect(engine.evaluate(policy, 'docs:read')).toBe(true);
    expect(engine.evaluate(policy, 'tools:execute')).toBe(true);
    expect(engine.evaluate(policy, 'docs:write')).toBe(false);
  });

  it('denies matching actions for a deny policy and allows others', () => {
    const engine = createPolicyEngine();
    const policy = {
      id: 'deny-danger',
      rules: ['shell:*', 'delete'],
      effect: 'deny' as const,
    };

    expect(engine.evaluate(policy, 'shell:rm')).toBe(false);
    expect(engine.evaluate(policy, 'delete')).toBe(false);
    expect(engine.evaluate(policy, 'docs:read')).toBe(true);
  });

  it('supports wildcard-only policies', () => {
    const engine = createPolicyEngine();
    expect(
      engine.evaluate({ id: 'a', rules: ['*'], effect: 'allow' }, 'x'),
    ).toBe(true);
    expect(
      engine.evaluate({ id: 'd', rules: ['*'], effect: 'deny' }, 'x'),
    ).toBe(false);
  });

  it('manages stored policies and validates ids', () => {
    const engine = createPolicyEngine();
    const policy = { id: 'p1', rules: ['*'], effect: 'allow' as const };
    engine.addPolicy(policy);
    expect(engine.getPolicy('p1')).toEqual(policy);
    expect(engine.listPolicies()).toEqual([policy]);
    engine.removePolicy('p1');
    expect(engine.getPolicy('p1')).toBeUndefined();
    expect(() => engine.addPolicy({ ...policy, id: '' })).toThrow(/non-empty/);
  });
});

describe('createPolicyEngineRuntime', () => {
  it('registers engines and evaluates using the default engine', () => {
    const runtime = createPolicyEngineRuntime();
    const engine = createPolicyEngine();
    runtime.registerEngine('custom', engine);
    expect(runtime.getEngine('custom')).toBe(engine);
    expect(
      runtime.evaluate(
        { id: 'p', rules: ['read:*'], effect: 'allow' },
        'read:file',
      ),
    ).toBe(true);
    expect(
      runtime.evaluate(
        { id: 'p', rules: ['write:*'], effect: 'allow' },
        'read',
      ),
    ).toBe(false);
    expect(() => runtime.registerEngine('', engine)).toThrow(/non-empty/);
  });
});
