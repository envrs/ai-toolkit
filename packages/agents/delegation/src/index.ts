export type DelegationRequest = {
  readonly task: string;
  readonly preferredAgent?: string;
  readonly priority: number;
};

export type DelegationStatus = 'accepted' | 'rejected' | 'pending';

export type DelegationResult = {
  readonly taskId: string;
  readonly assignedTo: string;
  readonly status: DelegationStatus;
  readonly result?: string;
  readonly reason?: string;
};

export interface DelegationManager {
  delegate(request: DelegationRequest): Promise<DelegationResult>;
  approve(taskId: string): Promise<void>;
  reject(taskId: string, reason: string): Promise<void>;
}

export interface DelegationEngine {
  registerDelegator(name: string, manager: DelegationManager): void;
  getDelegator(name: string): DelegationManager | undefined;
  delegate(request: DelegationRequest): Promise<DelegationResult>;
}

export type DelegationHandler = (
  task: string,
  request: DelegationRequest,
) => Promise<string | void> | string | void;

export type DelegationManagerOptions = {
  /** Named workers that can accept delegated tasks. */
  readonly agents?: readonly string[];
  /** Optional per-agent task handlers executed on approval. */
  readonly handlers?: Readonly<Record<string, DelegationHandler>>;
  /** Agent used when the request has no preferredAgent. */
  readonly defaultAgent?: string;
};

export interface ManagedDelegationManager extends DelegationManager {
  getTask(taskId: string): DelegationResult | undefined;
  listTasks(): readonly DelegationResult[];
}

export class DelegationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AI_DelegationError';
  }
}

export class TaskNotFoundError extends DelegationError {
  readonly taskId: string;

  constructor(taskId: string) {
    super(`Delegation task "${taskId}" not found.`);
    this.name = 'AI_DelegationTaskNotFoundError';
    this.taskId = taskId;
  }
}

type InternalTask = {
  readonly request: DelegationRequest;
  readonly result: DelegationResult;
};

export function createDelegationManager(
  options: DelegationManagerOptions = {},
): ManagedDelegationManager {
  const tasks = new Map<string, InternalTask>();
  const knownAgents = new Set<string>([
    ...(options.agents ?? []),
    ...Object.keys(options.handlers ?? {}),
    ...(options.defaultAgent ? [options.defaultAgent] : []),
  ]);
  let counter = 0;

  return {
    async delegate(request) {
      if (!request.task.trim()) {
        throw new DelegationError('Delegated task must be non-empty.');
      }
      if (!Number.isFinite(request.priority)) {
        throw new DelegationError(
          'Delegation priority must be a finite number.',
        );
      }

      const taskId = `task_${++counter}`;
      const assignedTo =
        request.preferredAgent ?? options.defaultAgent ?? [...knownAgents][0];

      if (assignedTo === undefined || !knownAgents.has(assignedTo)) {
        const rejected: DelegationResult = {
          taskId,
          assignedTo: assignedTo ?? 'unassigned',
          status: 'rejected',
          reason:
            assignedTo === undefined
              ? 'No agent available for delegation.'
              : `Agent "${assignedTo}" is not available.`,
        };
        tasks.set(taskId, { request, result: rejected });
        return rejected;
      }

      const pending: DelegationResult = {
        taskId,
        assignedTo,
        status: 'pending',
      };
      tasks.set(taskId, { request, result: pending });
      return pending;
    },

    async approve(taskId) {
      const entry = tasks.get(taskId);
      if (!entry) throw new TaskNotFoundError(taskId);
      const { result: task, request } = entry;
      if (task.status === 'accepted') return;
      if (task.status === 'rejected') {
        throw new DelegationError(
          `Task "${taskId}" was rejected and cannot be approved.`,
        );
      }

      const handler = options.handlers?.[task.assignedTo];
      let output: string | undefined;
      if (handler) {
        const value = await handler(request.task, request);
        output = value === undefined ? undefined : String(value);
      }
      tasks.set(taskId, {
        request,
        result: {
          ...task,
          status: 'accepted',
          result: output,
          reason: undefined,
        },
      });
    },

    async reject(taskId, reason) {
      const entry = tasks.get(taskId);
      if (!entry) throw new TaskNotFoundError(taskId);
      const { result: task, request } = entry;
      if (task.status === 'rejected') return;
      if (task.status === 'accepted') {
        throw new DelegationError(
          `Task "${taskId}" was already accepted and cannot be rejected.`,
        );
      }
      tasks.set(taskId, {
        request,
        result: { ...task, status: 'rejected', reason },
      });
    },

    getTask: taskId => tasks.get(taskId)?.result,

    listTasks: () =>
      [...tasks.values()]
        .sort((a, b) => a.request.priority - b.request.priority)
        .map(entry => entry.result),
  };
}

export function createDelegationEngine(
  defaultManager?: DelegationManager,
): DelegationEngine {
  const delegators = new Map<string, DelegationManager>();
  if (defaultManager) delegators.set('default', defaultManager);

  return {
    registerDelegator(name, manager) {
      if (!name) throw new DelegationError('Delegator name must be non-empty.');
      delegators.set(name, manager);
    },
    getDelegator: name => delegators.get(name),
    async delegate(request) {
      const manager =
        (request.preferredAgent
          ? delegators.get(request.preferredAgent)
          : undefined) ??
        delegators.get('default') ??
        delegators.values().next().value;
      if (!manager) {
        throw new DelegationError('No delegation manager is registered.');
      }
      return manager.delegate(request);
    },
  };
}
