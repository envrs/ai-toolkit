import { describe, expect, it } from 'vitest';
import { createRBACEngine, createRBACManager } from './index';

const adminRole = {
  id: 'admin',
  name: 'Admin',
  permissions: ['*'],
};
const readerRole = {
  id: 'reader',
  name: 'Reader',
  permissions: ['docs:read', 'tools:list*'],
};

describe('createRBACManager', () => {
  it('grants permissions from assigned roles', () => {
    const manager = createRBACManager({ roles: [readerRole] });
    expect(manager.getRole('reader')).toEqual(readerRole);
    expect(manager.listRoles()).toHaveLength(1);
    expect(manager.hasPermission('reader', 'docs:read')).toBe(true);
    expect(manager.hasPermission('reader', 'tools:list-all')).toBe(true);
    expect(manager.hasPermission('reader', 'docs:write')).toBe(false);
  });

  it('denies unknown roles and revokes roles', () => {
    const manager = createRBACManager();
    expect(manager.hasPermission('ghost', '*')).toBe(false);

    manager.assignRole(adminRole);
    expect(manager.hasPermission('admin', 'anything:at:all')).toBe(true);
    expect(manager.revokeRole('admin')).toBe(true);
    expect(manager.revokeRole('admin')).toBe(false);
    expect(manager.hasPermission('admin', 'anything')).toBe(false);
  });

  it('rejects empty role ids and handles regex metacharacters safely', () => {
    const manager = createRBACManager();
    expect(() => manager.assignRole({ ...readerRole, id: '' })).toThrow(
      /non-empty/,
    );
    manager.assignRole({
      id: 'literal',
      name: 'Literal',
      permissions: ['a.b(c)'],
    });
    expect(manager.hasPermission('literal', 'a.b(c)')).toBe(true);
    expect(manager.hasPermission('literal', 'axb(c)')).toBe(false);
  });

  it('replaces an existing role on reassignment', () => {
    const manager = createRBACManager();
    manager.assignRole(readerRole);
    manager.assignRole({
      id: 'reader',
      name: 'Reader',
      permissions: ['docs:write'],
    });
    expect(manager.hasPermission('reader', 'docs:read')).toBe(false);
    expect(manager.hasPermission('reader', 'docs:write')).toBe(true);
  });
});

describe('createRBACEngine', () => {
  it('denies by default and grants if any manager grants', () => {
    const engine = createRBACEngine();
    expect(engine.hasPermission('admin', '*')).toBe(false);

    const first = createRBACManager();
    const second = createRBACManager({ roles: [adminRole] });
    engine.registerManager('first', first);
    engine.registerManager('second', second);

    expect(engine.getManager('first')).toBe(first);
    expect(engine.hasPermission('admin', 'write')).toBe(true);
    expect(engine.hasPermission('unknown', 'write')).toBe(false);
    expect(() => engine.registerManager('', first)).toThrow(/non-empty/);
  });
});
