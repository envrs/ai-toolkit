import type { WorkflowDefinition, WorkflowStep } from '@ai-toolkit/workflow';

export type ExecutionResult = {
  readonly workflowId: string;
  readonly stepId: string;
  readonly status: 'success' | 'failure' | 'pending';
  readonly output: unknown;
};

export interface StepExecutor {
  execute(stepId: string, input: unknown): Promise<ExecutionResult>;
}

export interface WorkflowEngineRuntime {
  execute(workflowId: string): AsyncIterable<ExecutionResult>;
  parallelExecute(workflowId: string): Promise<ExecutionResult[]>;
}

export interface WorkflowEngineManager {
  createEngine(name: string): WorkflowEngineRuntime;
  getEngine(name: string): WorkflowEngineRuntime | undefined;
  registerWorkflow(workflow: WorkflowDefinition): void;
  setExecutor(executor: StepExecutor): void;
  listExecutions(workflowId: string): AsyncIterable<ExecutionResult>;
}

export type WorkflowEngineManagerOptions = {
  readonly workflows?: readonly WorkflowDefinition[];
  readonly executor?: StepExecutor;
};

function topologicalLayers(
  workflow: WorkflowDefinition,
): readonly (readonly WorkflowStep[])[] {
  const byId = new Map(workflow.steps.map(step => [step.id, step]));
  if (byId.size !== workflow.steps.length) {
    throw new Error(`Workflow "${workflow.id}" has duplicate step ids.`);
  }
  const completed = new Set<string>();
  const remaining = [...workflow.steps];
  const layers: WorkflowStep[][] = [];

  while (remaining.length > 0) {
    const ready = remaining.filter(step =>
      step.dependencies.every(dependency => completed.has(dependency)),
    );
    if (ready.length === 0) {
      throw new Error(
        `Workflow "${workflow.id}" contains a dependency cycle or unknown dependency.`,
      );
    }
    for (const step of ready) {
      completed.add(step.id);
      remaining.splice(remaining.indexOf(step), 1);
    }
    layers.push(ready);
  }
  return layers;
}

async function runStep(
  workflow: WorkflowDefinition,
  step: WorkflowStep,
  executor: StepExecutor,
): Promise<ExecutionResult> {
  try {
    const result = await executor.execute(step.id, {
      workflow,
      step,
    });
    return {
      workflowId: workflow.id,
      stepId: step.id,
      status: result.status,
      output: result.output,
    };
  } catch (error) {
    return {
      workflowId: workflow.id,
      stepId: step.id,
      status: 'failure',
      output: error instanceof Error ? error.message : String(error),
    };
  }
}

export function createWorkflowEngineManager(
  options: WorkflowEngineManagerOptions = {},
): WorkflowEngineManager {
  const workflows = new Map<string, WorkflowDefinition>();
  for (const workflow of options.workflows ?? []) {
    workflows.set(workflow.id, workflow);
  }
  let executor = options.executor;
  const engines = new Map<string, WorkflowEngineRuntime>();

  const runtime: WorkflowEngineRuntime = {
    async *execute(workflowId) {
      const workflow = workflows.get(workflowId);
      if (!workflow) throw new Error(`Workflow "${workflowId}" not found.`);
      if (!executor) throw new Error('No step executor is configured.');
      for (const layer of topologicalLayers(workflow)) {
        for (const step of layer) {
          yield await runStep(workflow, step, executor);
        }
      }
    },

    async parallelExecute(workflowId) {
      const workflow = workflows.get(workflowId);
      if (!workflow) throw new Error(`Workflow "${workflowId}" not found.`);
      if (!executor) throw new Error('No step executor is configured.');
      const results: ExecutionResult[] = [];
      for (const layer of topologicalLayers(workflow)) {
        const layerResults = await Promise.all(
          layer.map(step => runStep(workflow, step, executor!)),
        );
        results.push(...layerResults);
      }
      return results;
    },
  };

  return {
    createEngine(name) {
      if (!name) throw new Error('Engine name must be non-empty.');
      engines.set(name, runtime);
      return runtime;
    },
    getEngine: name => engines.get(name),
    registerWorkflow(workflow) {
      if (!workflow.id) throw new Error('Workflow id must be non-empty.');
      workflows.set(workflow.id, workflow);
    },
    setExecutor(next) {
      executor = next;
    },
    listExecutions(workflowId) {
      return runtime.execute(workflowId);
    },
  };
}
