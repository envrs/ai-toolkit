import { describe, expect, it } from 'vitest';
import {
  createId,
  DOMAIN_EVENT_TYPES,
  ID_PREFIXES,
  isIdOf,
  isTerminalTaskStatus,
  TASK_STATUSES,
  TERMINAL_TASK_STATUSES,
} from './index';

describe('ids', () => {
  it('creates prefixed opaque ids', () => {
    const id = createId(ID_PREFIXES.task);
    expect(id.startsWith('task_')).toBe(true);
    expect(isIdOf(id, 'task')).toBe(true);
    expect(isIdOf(id, 'proj')).toBe(false);
  });
});

describe('task status', () => {
  it('covers the blueprint state machine states', () => {
    for (const status of [
      'submitted',
      'validating',
      'queued',
      'planning',
      'running',
      'waiting_approval',
      'verifying',
      'needs_changes',
      'verified',
      'awaiting_publication_authorization',
      'publishing',
      'completed',
      'completed_without_publish',
      'rejected',
      'failed',
      'cancelled',
    ]) {
      expect(TASK_STATUSES).toContain(status);
    }
  });

  it('marks terminal states', () => {
    expect(isTerminalTaskStatus('completed')).toBe(true);
    expect(isTerminalTaskStatus('cancelled')).toBe(true);
    expect(isTerminalTaskStatus('running')).toBe(false);
    expect(TERMINAL_TASK_STATUSES).toHaveLength(5);
  });
});

describe('domain event types', () => {
  it('includes the lifecycle events from the blueprint', () => {
    for (const type of [
      'task.submitted',
      'task.planned',
      'task.started',
      'task.step.completed',
      'tool.authorized',
      'tool.denied',
      'approval.granted',
      'verification.completed',
      'candidate.verified',
      'publication.authorized',
      'draft_pr.created',
      'task.failed',
      'task.cancelled',
    ]) {
      expect(DOMAIN_EVENT_TYPES).toContain(type);
    }
  });
});
