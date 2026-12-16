import type { TaskSpec } from '@ai-toolkit/platform-contracts';
import type { EventEnvelope } from '@ai-toolkit/platform-contracts';
import type { StoredTask, TaskStore } from './task-store';

/** Development/test store. Not durable — do not use in production. */
export function createInMemoryTaskStore(): TaskStore {
  const tasks = new Map<string, StoredTask>();

  return {
    async get(taskId) {
      const record = tasks.get(taskId);
      return record
        ? { task: record.task, events: [...record.events] }
        : undefined;
    },
    async listByProject(projectId) {
      return [...tasks.values()]
        .filter(t => t.task.projectId === projectId)
        .map(t => ({ task: t.task, events: [...t.events] }));
    },
    async insert(record) {
      tasks.set(record.task.taskId, {
        task: record.task,
        events: [...record.events],
      });
    },
    async appendEvents(taskId, events: EventEnvelope[]) {
      const record = tasks.get(taskId);
      if (record) record.events.push(...events);
    },
    async save(next: TaskSpec, expectedVersion: number) {
      const record = tasks.get(next.taskId);
      if (!record || record.task.version !== expectedVersion) return false;
      record.task = next;
      return true;
    },
  };
}
