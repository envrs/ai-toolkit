import {
  createId,
  EVENT_SCHEMA_VERSION,
  ID_PREFIXES,
  type DomainEventType,
  type EventEnvelope,
  type SubmitTaskRequest,
  type TaskSpec,
  type TaskStatus,
} from '@ai-toolkit/platform-contracts';
import {
  ConcurrencyConflictError,
  createTask,
  transitionTask,
} from '@ai-toolkit/platform-domain';
import type { StoredTask, TaskStore } from './task-store';

export interface ControlPlaneOptions {
  store: TaskStore;
  /** Producer identity stamped on emitted domain events. */
  producer?: { service: string; identity: string };
  now?: () => Date;
}

export interface ControlPlane {
  submitTask(request: SubmitTaskRequest): Promise<StoredTask>;
  getTask(taskId: string): Promise<StoredTask | undefined>;
  listTasks(projectId: string): Promise<StoredTask[]>;
  cancelTask(taskId: string): Promise<StoredTask>;
  /**
   * Generic status transition used by workers/orchestrators. Emits the
   * canonical domain event when one exists for the target status.
   */
  transition(
    taskId: string,
    to: TaskStatus,
    payload?: Record<string, unknown>,
  ): Promise<StoredTask>;
}

const STATUS_EVENT: Partial<Record<TaskStatus, DomainEventType>> = {
  submitted: 'task.submitted',
  validating: 'task.validated',
  planning: 'task.planned',
  running: 'task.started',
  cancelled: 'task.cancelled',
  failed: 'task.failed',
};

function eventTypeFor(status: TaskStatus): DomainEventType | undefined {
  return STATUS_EVENT[status];
}

export function createControlPlane(options: ControlPlaneOptions): ControlPlane {
  const { store } = options;
  const producer = options.producer ?? {
    service: 'control-plane',
    identity: 'local',
  };
  const clock = options.now ?? (() => new Date());

  function envelope(
    record: StoredTask,
    eventType: DomainEventType,
    payload: Record<string, unknown>,
  ): EventEnvelope {
    const task = record.task;
    return {
      eventId: createId(ID_PREFIXES.event),
      eventType,
      schemaVersion: EVENT_SCHEMA_VERSION,
      occurredAt: clock().toISOString(),
      projectId: task.projectId,
      aggregateType: 'task',
      aggregateId: task.taskId,
      correlationId: task.taskId,
      producer,
      payload: { status: task.status, version: task.version, ...payload },
    };
  }

  async function persistTransition(
    stored: StoredTask,
    next: TaskSpec,
  ): Promise<StoredTask> {
    const saved = await store.save(next, stored.task.version);
    if (!saved) {
      throw new ConcurrencyConflictError(
        next.taskId,
        stored.task.version,
        next.version,
      );
    }
    const updated: StoredTask = { task: next, events: stored.events };
    const eventType = eventTypeFor(next.status);
    if (eventType) {
      const event = envelope(updated, eventType, {});
      await store.appendEvents(next.taskId, [event]);
      updated.events = [...stored.events, event];
    }
    return updated;
  }

  return {
    async submitTask(request) {
      const task = createTask(request);
      const record: StoredTask = { task, events: [] };
      await store.insert(record);
      const event = envelope(record, 'task.submitted', {});
      await store.appendEvents(task.taskId, [event]);
      return { task, events: [event] };
    },

    getTask: taskId => store.get(taskId),
    listTasks: projectId => store.listByProject(projectId),

    async cancelTask(taskId) {
      const stored = await store.get(taskId);
      if (!stored) {
        throw new TaskNotFoundError(taskId);
      }
      const next = transitionTask(
        stored.task,
        'cancelled',
        stored.task.version,
      );
      return persistTransition(stored, next);
    },

    async transition(taskId, to, payload = {}) {
      const stored = await store.get(taskId);
      if (!stored) {
        throw new TaskNotFoundError(taskId);
      }
      const next = transitionTask(stored.task, to, stored.task.version);
      const updated = await persistTransition(stored, next);
      // Attach caller payload to the emitted event when a canonical type exists.
      if (payload && Object.keys(payload).length > 0) {
        const eventType = eventTypeFor(to);
        if (eventType) {
          const event = envelope(updated, eventType, payload);
          await store.appendEvents(taskId, [event]);
          updated.events = [...updated.events, event];
        }
      }
      return updated;
    },
  };
}

export class TaskNotFoundError extends Error {
  constructor(taskId: string) {
    super(`Task not found: ${taskId}`);
    this.name = 'TaskNotFoundError';
  }
}
