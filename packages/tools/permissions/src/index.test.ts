import { describe, expect, it } from 'vitest';
import { createToolPermissionPolicy } from './index';

describe('createToolPermissionPolicy', () => {
  it('treats an allowlist as deny-by-default', () => {
    const policy = createToolPermissionPolicy({ allow: ['search', 'read'] });

    expect(policy.check('search', {}).allowed).toBe(true);
    expect(policy.check('read', {}).allowed).toBe(true);
    expect(policy.check('shell', {}).allowed).toBe(false);
    expect(policy.check('shell', {}).reason).toMatch(/allowlist/);
  });

  it('allows by default when only deny rules are configured', () => {
    const policy = createToolPermissionPolicy({ deny: ['shell'] });

    expect(policy.check('search', {}).allowed).toBe(true);
    expect(policy.check('shell', {}).allowed).toBe(false);
    expect(policy.check('shell', {}).reason).toMatch(/denied/);
  });

  it('lets deny rules override allow rules', () => {
    const policy = createToolPermissionPolicy({
      allow: [/^write.*/],
      deny: ['write_secrets'],
    });

    expect(policy.check('write_notes', {}).allowed).toBe(true);
    expect(policy.check('write_secrets', {}).allowed).toBe(false);
  });

  it('matches tool names by RegExp', () => {
    const policy = createToolPermissionPolicy({ allow: [/^read_/] });

    expect(policy.check('read_file', {}).allowed).toBe(true);
    expect(policy.check('delete_file', {}).allowed).toBe(false);
  });

  it('evaluates argument predicates for conditional rules', () => {
    const policy = createToolPermissionPolicy({
      deny: [
        {
          tool: 'query',
          when: args =>
            typeof args.sql === 'string' && /drop\s+table/i.test(args.sql),
        },
      ],
    });

    expect(policy.check('query', { sql: 'select 1' }).allowed).toBe(true);
    expect(policy.check('query', { sql: 'DROP TABLE users' }).allowed).toBe(
      false,
    );
  });

  it('honors an explicit defaultEffect', () => {
    const denyAll = createToolPermissionPolicy({ defaultEffect: 'deny' });
    expect(denyAll.check('anything', {}).allowed).toBe(false);

    const allowAll = createToolPermissionPolicy({
      allow: ['search'],
      defaultEffect: 'allow',
    });
    expect(allowAll.check('other', {}).allowed).toBe(true);
  });

  it('reports an explicit reason when denied', () => {
    const policy = createToolPermissionPolicy({ deny: ['shell'] });
    const decision = policy.check('shell', {});
    expect(decision).toEqual({
      allowed: false,
      reason: 'Tool "shell" is denied by policy.',
    });
  });
});
