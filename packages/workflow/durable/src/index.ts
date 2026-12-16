export type DurableExecution = {
  readonly executionId: string;
  readonly workflowId: string;
  readonly state: Record<string, unknown>;
  readonly persisted: boolean;
  readonly createdAt: number;
};

export interface DurableStore {
  persist(execution: DurableExecution): Promise<void>;
  restore(executionId: string): Promise<DurableExecution | undefined>;
  delete(executionId: string): Promise<void>;
}

export interface DurableEngine {
  persist(data: DurableExecution): Promise<void>;
  restore(executionId: string): Promise<DurableExecution | undefined>;
  checkpoint(
    executionId: string,
    state: Record<string, unknown>,
  ): Promise<void>;
  delete(executionId: string): Promise<void>;
}

export class ExecutionNotFoundError extends Error {
  readonly executionId: string;
  constructor(executionId: string) {
    super(`Durable execution "${executionId}" not found.`);
    this.name = 'AI_DurableExecutionNotFoundError';
    this.executionId = executionId;
  }
}

export function createMemoryDurableStore(): DurableStore {
  const executions = new Map<string, DurableExecution>();

  return {
    async persist(execution) {
      if (!execution.executionId) {
        throw new Error('Execution id must be non-empty.');
      }
      executions.set(execution.executionId, {
        ...execution,
        state: { ...execution.state },
        persisted: true,
      });
    },

    async restore(executionId) {
      const execution = executions.get(executionId);
      if (!execution) return undefined;
      return { ...execution, state: { ...execution.state } };
    },

    async delete(executionId) {
      executions.delete(executionId);
    },
  };
}

export function createDurableEngine(store: DurableStore): DurableEngine {
  return {
    persist: data => store.persist(data),

    restore: id => store.restore(id),

    async checkpoint(executionId, state) {
      const existing = await store.restore(executionId);
      if (!existing) throw new ExecutionNotFoundError(executionId);
      await store.persist({
        ...existing,
        state: { ...state },
        persisted: true,
      });
    },

    delete: id => store.delete(id),
  };
}
