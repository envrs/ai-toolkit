import { createId } from '@ai-toolkit/platform-contracts';
import type {
  WorkflowDefinitionImpl,
  WorkflowEngine,
  WorkflowRun,
  WorkflowStep,
  WorkflowStepContext,
} from './types';

interface StoredRun {
  run: WorkflowRun;
  def: WorkflowDefinitionImpl<unknown, unknown>;
  input: unknown;
  controller: AbortController;
}

/**
 * In-memory workflow engine for development and tests. Runs steps serially,
 * persists run state in a map (cursor-based resume), honors cancellation via
 * AbortSignal, and checkpoints each completed step so resume continues where
 * the run left off. Not durable across process restarts — that is the
 * Postgres/Temporal adapter's job.
 */
export function createInMemoryWorkflowEngine(
  options: {
    now?: () => Date;
    idFactory?: () => string;
  } = {},
): WorkflowEngine {
  const now = options.now ?? (() => new Date());
  const runs = new Map<string, StoredRun>();
  const defs = new Map<string, WorkflowDefinitionImpl<unknown, unknown>>();

  function touch(run: WorkflowRun): void {
    run.updatedAt = now().toISOString();
  }

  async function execute(stored: StoredRun): Promise<void> {
    const { run, def, controller } = stored;
    let input = stored.input;
    const ctx: WorkflowStepContext = {
      runId: run.runId,
      signal: controller.signal,
    };
    let cursor = run.cursor;
    for (let i = cursor; i < def.steps.length; i++) {
      if (controller.signal.aborted) {
        run.status = 'cancelled';
        touch(run);
        return;
      }
      const step: WorkflowStep<unknown, unknown> = def.steps[i];
      try {
        const out = await step.run(input, ctx);
        input = out;
        stored.input = input; // checkpoint for resume
        run.cursor = i + 1;
        touch(run);
      } catch (err) {
        if (controller.signal.aborted) {
          run.status = 'cancelled';
          touch(run);
          return;
        }
        run.status = 'failed';
        run.error = {
          code: 'step_failed',
          message: err instanceof Error ? err.message : String(err),
        };
        touch(run);
        return;
      }
    }
    run.status = 'completed';
    run.result = input;
    touch(run);
  }

  return {
    async start(def, input) {
      const runId = (options.idFactory ?? (() => createId('run')))();
      defs.set(def.workflowId, def as WorkflowDefinitionImpl<unknown, unknown>);
      const run: WorkflowRun = {
        runId,
        workflowId: def.workflowId,
        status: 'running',
        cursor: 0,
        createdAt: now().toISOString(),
        updatedAt: now().toISOString(),
      };
      const stored: StoredRun = {
        run,
        def: def as WorkflowDefinitionImpl<unknown, unknown>,
        input,
        controller: new AbortController(),
      };
      runs.set(runId, stored);
      // Fire-and-forget: callers poll get()/events for progress.
      void execute(stored);
      return { ...run };
    },
    async resume(runId) {
      const stored = runs.get(runId);
      if (!stored) throw new Error(`unknown workflow run ${runId}`);
      if (stored.run.status === 'running' || stored.run.status === 'waiting') {
        return { ...stored.run };
      }
      if (
        stored.run.status === 'cancelled' ||
        stored.run.status === 'completed'
      ) {
        return { ...stored.run };
      }
      stored.run.status = 'running';
      touch(stored.run);
      void execute(stored);
      return { ...stored.run };
    },
    async cancel(runId) {
      const stored = runs.get(runId);
      if (!stored) throw new Error(`unknown workflow run ${runId}`);
      stored.controller.abort();
      if (stored.run.status === 'running' || stored.run.status === 'waiting') {
        stored.run.status = 'cancelled';
        touch(stored.run);
      }
      return { ...stored.run };
    },
    get(runId) {
      const stored = runs.get(runId);
      return stored ? { ...stored.run } : undefined;
    },
  };
}
