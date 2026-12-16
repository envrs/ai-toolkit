import { describe, expect, it } from 'vitest';
import type { SubmitTaskRequest } from '@ai-toolkit/platform-contracts';
import { createControlPlane } from './control-plane';
import { createInMemoryTaskStore } from './in-memory-task-store';
import { TaskNotFoundError } from './control-plane';

const request: SubmitTaskRequest = {
  schemaVersion: '1.0',
  projectId: 'proj_1',
  repository: {
    repositoryId: 'repo_1',
    provider: 'github',
    owner: 'acme',
    name: 'service',
    baseSha: 'a'.repeat(40),
  },
  objective: 'Add correlation IDs',
  acceptanceCriteria: [
    { id: 'AC-1', description: 'IDs propagate', verification: 'unit_test' },
  ],
};

describe('control plane', () => {
  it('submits, reads, lists and cancels a task', async () => {
    const cp = createControlPlane({ store: createInMemoryTaskStore() });
    const created = await cp.submitTask(request);
    expect(created.task.status).toBe('submitted');
    expect(created.events[0]?.eventType).toBe('task.submitted');

    const fetched = await cp.getTask(created.task.taskId);
    expect(fetched?.task.taskId).toBe(created.task.taskId);

    const listed = await cp.listTasks('proj_1');
    expect(listed).toHaveLength(1);

    const cancelled = await cp.cancelTask(created.task.taskId);
    expect(cancelled.task.status).toBe('cancelled');
    expect(cancelled.task.version).toBe(2);
    expect(cancelled.events.map(e => e.eventType)).toContain('task.cancelled');
  });

  it('returns undefined / throws for unknown tasks', async () => {
    const cp = createControlPlane({ store: createInMemoryTaskStore() });
    expect(await cp.getTask('task_missing')).toBeUndefined();
    await expect(cp.cancelTask('task_missing')).rejects.toBeInstanceOf(
      TaskNotFoundError,
    );
  });
});
