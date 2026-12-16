import {
  createId,
  ID_PREFIXES,
  TASK_SCHEMA_VERSION,
  type SubmitTaskRequest,
  type TaskSpec,
  type TaskStatus,
} from '@ai-toolkit/platform-contracts';
import { assertTransition } from './task-state-machine';
import { ConcurrencyConflictError, ValidationError } from './errors';

function now(): string {
  return new Date().toISOString();
}

export function validateSubmitTaskRequest(request: SubmitTaskRequest): void {
  if (!request.projectId) {
    throw new ValidationError('projectId is required', 'projectId');
  }
  if (!request.repository?.repositoryId || !request.repository.baseSha) {
    throw new ValidationError(
      'repository.repositoryId and repository.baseSha are required',
      'repository',
    );
  }
  if (!request.objective?.trim()) {
    throw new ValidationError('objective must not be empty', 'objective');
  }
  if (!request.acceptanceCriteria?.length) {
    throw new ValidationError(
      'at least one acceptance criterion is required',
      'acceptanceCriteria',
    );
  }
}

/** Creates a new task in `submitted` state. Validates the request first. */
export function createTask(request: SubmitTaskRequest): TaskSpec {
  validateSubmitTaskRequest(request);
  const timestamp = now();
  return {
    schemaVersion: request.schemaVersion ?? TASK_SCHEMA_VERSION,
    taskId: createId(ID_PREFIXES.task),
    projectId: request.projectId,
    repository: request.repository,
    objective: request.objective,
    acceptanceCriteria: request.acceptanceCriteria,
    constraints: request.constraints,
    requiredCapabilities: request.requiredCapabilities ?? [],
    approvalPolicy: request.approvalPolicy ?? {
      mode: 'manual',
      publicationRequiresApproval: true,
    },
    status: 'submitted',
    version: 1,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

/**
 * Applies a state transition. Returns a new TaskSpec with an incremented
 * version; the input is not mutated. `expectedVersion` implements optimistic
 * concurrency — pass the version the caller read.
 */
export function transitionTask(
  task: TaskSpec,
  to: TaskStatus,
  expectedVersion: number,
): TaskSpec {
  if (task.version !== expectedVersion) {
    throw new ConcurrencyConflictError(
      task.taskId,
      expectedVersion,
      task.version,
    );
  }
  assertTransition(task.status, to);
  return {
    ...task,
    status: to,
    version: task.version + 1,
    updatedAt: now(),
  };
}
