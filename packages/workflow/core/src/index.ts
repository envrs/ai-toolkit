export type WorkflowDefinition = {
  readonly id: string;
  readonly name: string;
  readonly description?: string;
  readonly steps: readonly WorkflowStep[];
};

export type WorkflowStep = {
  readonly id: string;
  readonly action: string;
  readonly dependencies: readonly string[];
};

export type WorkflowStatus =
  | 'draft'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface WorkflowEngine {
  register(workflow: WorkflowDefinition): void;
  get(id: string): WorkflowDefinition | undefined;
  run(id: string): Promise<WorkflowStatus>;
  cancel(id: string): void;
  status(id: string): WorkflowStatus | undefined;
}

export interface WorkflowManager {
  create(definition: WorkflowDefinition): WorkflowDefinition;
  execute(id: string): Promise<WorkflowStatus>;
  list(): readonly WorkflowDefinition[];
}

export type WorkflowActionHandler = (
  step: WorkflowStep,
  workflow: WorkflowDefinition,
  context: { readonly abortSignal: AbortSignal },
) => Promise<unknown> | unknown;

export type WorkflowEngineOptions = {
  /** Executes a step's action. Required for steps to succeed. */
  readonly executeStep?: WorkflowActionHandler;
  /** Named action handlers; fallback when `executeStep` is absent. */
  readonly actions?: Readonly<Record<string, WorkflowActionHandler>>;
};

export class WorkflowNotFoundError extends Error {
  readonly workflowId: string;
  constructor(workflowId: string) {
    super(`Workflow "${workflowId}" not found.`);
    this.name = 'AI_WorkflowNotFoundError';
    this.workflowId = workflowId;
  }
}

export class WorkflowValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AI_WorkflowValidationError';
  }
}

function validateWorkflow(workflow: WorkflowDefinition): void {
  if (!workflow.id)
    throw new WorkflowValidationError('Workflow id must be non-empty.');
  const ids = new Set<string>();
  for (const step of workflow.steps) {
    if (!step.id)
      throw new WorkflowValidationError('Workflow step id must be non-empty.');
    if (ids.has(step.id)) {
      throw new WorkflowValidationError(
        `Duplicate workflow step id "${step.id}".`,
      );
    }
    ids.add(step.id);
  }
  for (const step of workflow.steps) {
    for (const dependency of step.dependencies) {
      if (!ids.has(dependency)) {
        throw new WorkflowValidationError(
          `Step "${step.id}" depends on unknown step "${dependency}".`,
        );
      }
      if (dependency === step.id) {
        throw new WorkflowValidationError(
          `Step "${step.id}" cannot depend on itself.`,
        );
      }
    }
  }
  const byId = new Map(workflow.steps.map(step => [step.id, step]));
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (id: string) => {
    if (visiting.has(id)) {
      throw new WorkflowValidationError(
        `Workflow contains a dependency cycle at "${id}".`,
      );
    }
    if (visited.has(id)) return;
    visiting.add(id);
    for (const dependency of byId.get(id)?.dependencies ?? [])
      visit(dependency);
    visiting.delete(id);
    visited.add(id);
  };
  for (const step of workflow.steps) visit(step.id);
}

function topologicalOrder(
  steps: readonly WorkflowStep[],
): readonly WorkflowStep[] {
  const byId = new Map(steps.map(step => [step.id, step]));
  const ordered: WorkflowStep[] = [];
  const visited = new Set<string>();
  const visit = (step: WorkflowStep) => {
    if (visited.has(step.id)) return;
    visited.add(step.id);
    for (const dependency of step.dependencies) visit(byId.get(dependency)!);
    ordered.push(step);
  };
  for (const step of steps) visit(step);
  return ordered;
}

export function createWorkflowEngine(
  options: WorkflowEngineOptions = {},
): WorkflowEngine {
  const workflows = new Map<string, WorkflowDefinition>();
  const statuses = new Map<string, WorkflowStatus>();
  const controllers = new Map<string, AbortController>();

  const resolveHandler = (action: string): WorkflowActionHandler | undefined =>
    options.actions?.[action] ?? options.executeStep;

  return {
    register(workflow) {
      validateWorkflow(workflow);
      workflows.set(workflow.id, workflow);
      statuses.set(workflow.id, 'draft');
    },

    get: id => workflows.get(id),

    status: id => statuses.get(id),

    async cancel(id) {
      const controller = controllers.get(id);
      if (controller) {
        controller.abort();
        controllers.delete(id);
      }
      if (workflows.has(id)) statuses.set(id, 'cancelled');
    },

    async run(id) {
      const workflow = workflows.get(id);
      if (!workflow) throw new WorkflowNotFoundError(id);
      validateWorkflow(workflow);

      const controller = new AbortController();
      controllers.set(id, controller);
      statuses.set(id, 'running');
      let status: WorkflowStatus = 'completed';
      try {
        for (const step of topologicalOrder(workflow.steps)) {
          if (controller.signal.aborted) {
            status = 'cancelled';
            break;
          }
          const handler = resolveHandler(step.action);
          if (!handler) {
            throw new Error(
              `No action handler registered for workflow step action "${step.action}".`,
            );
          }
          await handler(step, workflow, { abortSignal: controller.signal });
          if (controller.signal.aborted) {
            status = 'cancelled';
            break;
          }
        }
      } catch {
        status = 'failed';
      } finally {
        if (controllers.get(id) === controller) controllers.delete(id);
        statuses.set(id, status === 'cancelled' ? 'cancelled' : status);
      }
      if (controller.signal.aborted) status = 'cancelled';
      statuses.set(id, status);
      return status;
    },
  };
}
