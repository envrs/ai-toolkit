export const WORKFLOW_SCHEMA_VERSION = '1.0' as const;

/** Serializable workflow definition input (SDK types stay out — ADR-0004). */
export interface WorkflowDefinition {
  workflowId: string;
  /** e.g. 'task_lifecycle_v1'. */
  name: string;
  /** Top-level input payload (task spec, plan, etc.). */
  input: unknown;
}

export type WorkflowRunStatus =
  | 'running'
  | 'waiting'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface WorkflowRun {
  runId: string;
  workflowId: string;
  status: WorkflowRunStatus;
  /** Last completed step index / cursor for resume. */
  cursor: number;
  result?: unknown;
  error?: { code: string; message: string };
  createdAt: string;
  updatedAt: string;
}

/** A unit of work inside a workflow. Steps are serial in the v1 engine. */
export interface WorkflowStep<I = unknown, O = unknown> {
  stepId: string;
  run(input: I, ctx: WorkflowStepContext): Promise<O>;
}

export interface WorkflowStepContext {
  runId: string;
  signal: AbortSignal;
}

export interface WorkflowDefinitionImpl<I = unknown, O = unknown> {
  workflowId: string;
  steps: WorkflowStep<I, O>[];
}

/**
 * Port over the durable-workflow substrate (Temporal-style). The dev engine
 * is in-memory; the same interface will be backed by Temporal/Postgres later.
 */
export interface WorkflowEngine {
  start<I, O>(
    def: WorkflowDefinitionImpl<I, O>,
    input: I,
  ): Promise<WorkflowRun>;
  /** Resume a waiting/failed run from its cursor. */
  resume(runId: string): Promise<WorkflowRun>;
  cancel(runId: string): Promise<WorkflowRun>;
  get(runId: string): WorkflowRun | undefined;
}
