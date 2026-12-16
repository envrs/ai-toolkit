import type { TaskStatus } from '@ai-toolkit/platform-contracts';
import { isTerminalTaskStatus } from '@ai-toolkit/platform-contracts';
import { InvalidTransitionError } from './errors';

/**
 * Allowed task transitions, mirroring the state machine in
 * architecture/PLAN/architecture/03-agent-and-workflow-runtime.md §2.
 * Agents never set task status directly; only domain code transitions it.
 */
export const TASK_TRANSITIONS: Readonly<
  Record<TaskStatus, readonly TaskStatus[]>
> = {
  submitted: ['validating', 'cancelled'],
  validating: ['queued', 'rejected', 'cancelled'],
  queued: ['planning', 'cancelled'],
  planning: ['running', 'failed', 'cancelled'],
  running: ['waiting_approval', 'verifying', 'failed', 'cancelled'],
  waiting_approval: ['running', 'cancelled'],
  verifying: ['needs_changes', 'verified', 'failed'],
  needs_changes: ['planning'],
  verified: ['awaiting_publication_authorization'],
  awaiting_publication_authorization: [
    'publishing',
    'completed_without_publish',
  ],
  publishing: ['completed'],
  completed: [],
  completed_without_publish: [],
  rejected: [],
  failed: [],
  cancelled: [],
};

export function canTransition(from: TaskStatus, to: TaskStatus): boolean {
  return TASK_TRANSITIONS[from].includes(to);
}

export function assertTransition(from: TaskStatus, to: TaskStatus): void {
  if (isTerminalTaskStatus(from)) {
    throw new InvalidTransitionError(
      `Task in terminal state "${from}" cannot transition to "${to}"`,
      from,
      to,
    );
  }
  if (!canTransition(from, to)) {
    throw new InvalidTransitionError(
      `Invalid task transition "${from}" -> "${to}"`,
      from,
      to,
    );
  }
}
