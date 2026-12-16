import type { EventEnvelope, TaskSpec } from '@ai-toolkit/platform-contracts';

export interface StoredTask {
  task: TaskSpec;
  events: EventEnvelope[];
}

/**
 * Durable task store port. The Postgres implementation (with transactional
 * outbox) replaces the in-memory default once the persistence stack is chosen
 * (see architecture/REFACTORING_PLAN.md decision D4).
 */
export interface TaskStore {
  get(taskId: string): Promise<StoredTask | undefined>;
  listByProject(projectId: string): Promise<StoredTask[]>;
  insert(record: StoredTask): Promise<void>;
  appendEvents(taskId: string, events: EventEnvelope[]): Promise<void>;
  /**
   * Persists `next` iff the stored version still equals
   * `expectedVersion`. Returns false on concurrency conflict.
   */
  save(next: TaskSpec, expectedVersion: number): Promise<boolean>;
}
