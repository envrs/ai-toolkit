import { describe, expect, it } from 'vitest';
import type {
  SubmitTaskRequest,
  TaskSpec,
} from '@ai-toolkit/platform-contracts';
import {
  canTransition,
  ConcurrencyConflictError,
  createTask,
  InvalidTransitionError,
  TASK_TRANSITIONS,
  transitionTask,
  validateSubmitTaskRequest,
  ValidationError,
} from './index';

const validRequest: SubmitTaskRequest = {
  schemaVersion: '1.0',
  projectId: 'proj_1',
  repository: {
    repositoryId: 'repo_1',
    provider: 'github',
    owner: 'acme',
    name: 'service',
    baseSha: 'a'.repeat(40),
  },
  objective: 'Add request correlation IDs',
  acceptanceCriteria: [
    {
      id: 'AC-1',
      description: 'IDs are propagated',
      verification: 'unit_test',
    },
  ],
};

function driveTo(
  task: TaskSpec,
  statuses: Parameters<typeof transitionTask>[1][],
) {
  let current = task;
  for (const status of statuses) {
    current = transitionTask(current, status, current.version);
  }
  return current;
}

describe('validateSubmitTaskRequest', () => {
  it('accepts a valid request', () => {
    expect(() => validateSubmitTaskRequest(validRequest)).not.toThrow();
  });

  it('rejects missing project, repo, objective, criteria', () => {
    expect(() =>
      validateSubmitTaskRequest({ ...validRequest, projectId: '' }),
    ).toThrow(ValidationError);
    expect(() =>
      validateSubmitTaskRequest({
        ...validRequest,
        repository: { ...validRequest.repository, baseSha: '' },
      }),
    ).toThrow(ValidationError);
    expect(() =>
      validateSubmitTaskRequest({ ...validRequest, objective: '  ' }),
    ).toThrow(ValidationError);
    expect(() =>
      validateSubmitTaskRequest({ ...validRequest, acceptanceCriteria: [] }),
    ).toThrow(ValidationError);
  });
});

describe('createTask', () => {
  it('creates a submitted task at version 1', () => {
    const task = createTask(validRequest);
    expect(task.taskId).toMatch(/^task_/);
    expect(task.status).toBe('submitted');
    expect(task.version).toBe(1);
    expect(task.approvalPolicy?.publicationRequiresApproval).toBe(true);
  });
});

describe('transitionTask', () => {
  it('walks the happy path to verified', () => {
    const task = createTask(validRequest);
    const verified = driveTo(task, [
      'validating',
      'queued',
      'planning',
      'running',
      'verifying',
      'verified',
    ]);
    expect(verified.status).toBe('verified');
    expect(verified.version).toBe(7);
  });

  it('rejects illegal transitions', () => {
    const task = createTask(validRequest);
    expect(() => transitionTask(task, 'completed', 1)).toThrow(
      InvalidTransitionError,
    );
    expect(() => transitionTask(task, 'running', 1)).toThrow(
      InvalidTransitionError,
    );
  });

  it('rejects transitions out of terminal states', () => {
    const cancelled = driveTo(createTask(validRequest), [
      'validating',
      'queued',
      'cancelled',
    ]);
    expect(() =>
      transitionTask(cancelled, 'planning', cancelled.version),
    ).toThrow(InvalidTransitionError);
  });

  it('enforces optimistic concurrency', () => {
    const task = createTask(validRequest);
    expect(() => transitionTask(task, 'validating', 99)).toThrow(
      ConcurrencyConflictError,
    );
    const moved = transitionTask(task, 'validating', 1);
    expect(() => transitionTask(moved, 'queued', 1)).toThrow(
      ConcurrencyConflictError,
    );
  });

  it('supports the approval and publication path', () => {
    const task = driveTo(createTask(validRequest), [
      'validating',
      'queued',
      'planning',
      'running',
      'waiting_approval',
      'running',
      'verifying',
      'verified',
      'awaiting_publication_authorization',
      'publishing',
      'completed',
    ]);
    expect(task.status).toBe('completed');
    expect(canTransition('completed', 'running')).toBe(false);
  });

  it('every non-terminal state has at least one outgoing transition', () => {
    for (const [from, targets] of Object.entries(TASK_TRANSITIONS)) {
      if (
        [
          'completed',
          'completed_without_publish',
          'rejected',
          'failed',
          'cancelled',
        ].includes(from)
      ) {
        expect(targets).toHaveLength(0);
      } else {
        expect(targets.length).toBeGreaterThan(0);
      }
    }
  });
});
