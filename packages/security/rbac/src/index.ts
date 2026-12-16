import { AITOOLKITError } from '@ai-toolkit/provider';

export type Role = {
  readonly id: string;
  readonly name: string;
  readonly permissions: readonly string[];
};

export interface RBACManager {
  assignRole(role: Role): void;
  revokeRole(roleId: string): boolean;
  getRole(roleId: string): Role | undefined;
  listRoles(): readonly Role[];
  hasPermission(roleId: string, permission: string): boolean;
}

export interface RBACEngine {
  registerManager(name: string, manager: RBACManager): void;
  getManager(name: string): RBACManager | undefined;
  hasPermission(roleId: string, permission: string): boolean;
}

export type RBACManagerOptions = {
  readonly roles?: readonly Role[];
};

function patternMatches(pattern: string, value: string): boolean {
  if (pattern === '*' || pattern === value) return true;
  const escaped = pattern
    .split('*')
    .map(part => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${escaped}$`).test(value);
}

export function createRBACManager(
  options: RBACManagerOptions = {},
): RBACManager {
  const roles = new Map<string, Role>();

  const manager: RBACManager = {
    assignRole(role) {
      if (!role.id) {
        throw new AITOOLKITError({
          name: 'AI_RBACError',
          message: 'Role id must be non-empty.',
        });
      }
      roles.set(role.id, { ...role, permissions: [...role.permissions] });
    },

    revokeRole: roleId => roles.delete(roleId),

    getRole: roleId => roles.get(roleId),

    listRoles: () => [...roles.values()],

    hasPermission(roleId, permission) {
      const role = roles.get(roleId);
      if (!role) return false;
      return role.permissions.some(pattern =>
        patternMatches(pattern, permission),
      );
    },
  };

  for (const role of options.roles ?? []) manager.assignRole(role);
  return manager;
}

export function createRBACEngine(): RBACEngine {
  const managers = new Map<string, RBACManager>();

  return {
    registerManager(name, manager) {
      if (!name) {
        throw new AITOOLKITError({
          name: 'AI_RBACError',
          message: 'RBAC manager name must be non-empty.',
        });
      }
      managers.set(name, manager);
    },
    getManager: name => managers.get(name),
    hasPermission(roleId, permission) {
      for (const manager of managers.values()) {
        if (manager.hasPermission(roleId, permission)) return true;
      }
      return false;
    },
  };
}
