import { AITOOLKITError } from '@ai-toolkit/provider';

export type IsolationBoundary = {
  readonly id: string;
  readonly resource: string;
  readonly tenant: string;
  readonly isolated: boolean;
};

export interface IsolationManager {
  createBoundary(boundary: IsolationBoundary): Promise<void>;
  enforce(boundaryId: string): Promise<void>;
  checkIsolation(boundaryId: string): Promise<boolean>;
}

export interface IsolationEngine {
  registerManager(name: string, manager: IsolationManager): void;
  getManager(name: string): IsolationManager | undefined;
  createBoundary(boundary: IsolationBoundary): Promise<void>;
}

export interface ManagedIsolationManager extends IsolationManager {
  getBoundary(boundaryId: string): IsolationBoundary | undefined;
  listBoundaries(): readonly IsolationBoundary[];
  removeBoundary(boundaryId: string): Promise<boolean>;
}

function isolationError(message: string): AITOOLKITError {
  return new AITOOLKITError({ name: 'AI_IsolationError', message });
}

export function createIsolationManager(): ManagedIsolationManager {
  const boundaries = new Map<string, IsolationBoundary>();

  return {
    async createBoundary(boundary) {
      if (!boundary.id) throw isolationError('Boundary id must be non-empty.');
      if (!boundary.resource || !boundary.tenant) {
        throw isolationError('Boundary resource and tenant must be non-empty.');
      }
      if (boundaries.has(boundary.id)) {
        throw isolationError(`Boundary "${boundary.id}" already exists.`);
      }
      boundaries.set(boundary.id, { ...boundary });
    },

    async enforce(boundaryId) {
      const boundary = boundaries.get(boundaryId);
      if (!boundary) {
        throw isolationError(`Boundary "${boundaryId}" not found.`);
      }
      // Enforcement verifies that the declared boundary is actually isolated.
      // A boundary declared as non-isolated cannot be silently upgraded.
      if (!boundary.isolated) {
        throw isolationError(
          `Boundary "${boundaryId}" is not isolated and cannot be enforced.`,
        );
      }
    },

    async checkIsolation(boundaryId) {
      return boundaries.get(boundaryId)?.isolated === true;
    },

    getBoundary: boundaryId => boundaries.get(boundaryId),

    listBoundaries: () => [...boundaries.values()],

    async removeBoundary(boundaryId) {
      return boundaries.delete(boundaryId);
    },
  };
}

export function createIsolationEngine(): IsolationEngine {
  const fallback = createIsolationManager();
  const managers = new Map<string, IsolationManager>();

  return {
    registerManager(name, manager) {
      if (!name)
        throw isolationError('Isolation manager name must be non-empty.');
      managers.set(name, manager);
    },
    getManager: name => managers.get(name),
    async createBoundary(boundary) {
      const target = managers.values().next().value ?? fallback;
      await target.createBoundary(boundary);
    },
  };
}
