export const TASK_SCHEMA_VERSION = '1.0' as const;

export const TASK_STATUSES = [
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
] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number];

export type TerminalTaskStatus =
  | 'completed'
  | 'completed_without_publish'
  | 'rejected'
  | 'failed'
  | 'cancelled';

export const TERMINAL_TASK_STATUSES: readonly TerminalTaskStatus[] = [
  'completed',
  'completed_without_publish',
  'rejected',
  'failed',
  'cancelled',
];

export function isTerminalTaskStatus(status: TaskStatus): boolean {
  return (TERMINAL_TASK_STATUSES as readonly string[]).includes(status);
}
