export type PlanStep = {
  readonly id: string;
  readonly description: string;
  readonly dependencies: readonly string[];
  readonly completed: boolean;
};

export type Plan = {
  readonly id: string;
  readonly steps: readonly PlanStep[];
  readonly objective: string;
};

export interface Planner {
  createPlan(objective: string): Promise<Plan>;
  updatePlan(planId: string, steps: readonly PlanStep[]): Promise<Plan>;
  executePlan(plan: Plan): AsyncIterable<PlanStep>;
}

export interface PlanningEngine {
  registerPlanner(name: string, planner: Planner): void;
  getPlanner(name: string): Planner | undefined;
  createPlan(objective: string): Promise<Plan>;
}

export class PlannerNotFoundError extends Error {
  constructor() {
    super('No planner is registered.');
    this.name = 'AI_PlannerNotFoundError';
  }
}

export class InvalidPlanError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AI_InvalidPlanError';
  }
}

export type PlanStepInput = {
  readonly description: string;
  readonly dependencies?: readonly string[];
};

export type PlannerOptions = {
  /** Split an objective into steps. Default: non-empty lines/semicolon segments. */
  readonly decompose?: (objective: string) => readonly PlanStepInput[];
  /** Runs for each step during executePlan. */
  readonly executeStep?: (
    step: PlanStep,
    plan: Plan,
  ) => Promise<unknown> | unknown;
  readonly idPrefix?: string;
};

function defaultDecompose(objective: string): readonly PlanStepInput[] {
  const parts = objective
    .split(/[\n;]+/)
    .map(part => part.trim())
    .filter(part => part.length > 0);
  return parts.map(part => ({ description: part }));
}

function validateSteps(steps: readonly PlanStep[]): void {
  const ids = new Set<string>();
  for (const step of steps) {
    if (!step.id) throw new InvalidPlanError('Plan step id must be non-empty.');
    if (ids.has(step.id)) {
      throw new InvalidPlanError(`Duplicate plan step id "${step.id}".`);
    }
    ids.add(step.id);
  }
  for (const step of steps) {
    for (const dependency of step.dependencies) {
      if (!ids.has(dependency)) {
        throw new InvalidPlanError(
          `Step "${step.id}" depends on unknown step "${dependency}".`,
        );
      }
      if (dependency === step.id) {
        throw new InvalidPlanError(
          `Step "${step.id}" cannot depend on itself.`,
        );
      }
    }
  }

  // Cycle detection (DFS colors).
  const byId = new Map(steps.map(step => [step.id, step]));
  const state = new Map<string, 0 | 1 | 2>();
  const visit = (id: string) => {
    const current = state.get(id) ?? 0;
    if (current === 1) {
      throw new InvalidPlanError(
        `Plan contains a dependency cycle at "${id}".`,
      );
    }
    if (current === 2) return;
    state.set(id, 1);
    for (const dependency of byId.get(id)?.dependencies ?? [])
      visit(dependency);
    state.set(id, 2);
  };
  for (const step of steps) visit(step.id);
}

function topologicalOrder(steps: readonly PlanStep[]): readonly PlanStep[] {
  const byId = new Map(steps.map(step => [step.id, step]));
  const ordered: PlanStep[] = [];
  const visited = new Set<string>();
  const visit = (step: PlanStep) => {
    if (visited.has(step.id)) return;
    visited.add(step.id);
    for (const dependency of step.dependencies) {
      visit(byId.get(dependency)!);
    }
    ordered.push(step);
  };
  for (const step of steps) visit(step);
  return ordered;
}

export function createPlanner(options: PlannerOptions = {}): Planner {
  const decompose = options.decompose ?? defaultDecompose;
  const idPrefix = options.idPrefix ?? 'step';
  const plans = new Map<string, Plan>();
  let planCounter = 0;

  function toSteps(inputs: readonly PlanStepInput[]): PlanStep[] {
    const steps: PlanStep[] = [];
    for (let index = 0; index < inputs.length; index++) {
      const input = inputs[index]!;
      const dependencies =
        input.dependencies ?? (index === 0 ? [] : [`${idPrefix}_${index}`]);
      steps.push({
        id: `${idPrefix}_${index + 1}`,
        description: input.description,
        dependencies: [...dependencies],
        completed: false,
      });
    }
    validateSteps(steps);
    return steps;
  }

  return {
    async createPlan(objective) {
      if (!objective.trim()) {
        throw new InvalidPlanError('Plan objective must be non-empty.');
      }
      const steps = toSteps(decompose(objective));
      const plan: Plan = {
        id: `plan_${++planCounter}`,
        objective,
        steps,
      };
      plans.set(plan.id, plan);
      return plan;
    },

    async updatePlan(planId, steps) {
      const existing = plans.get(planId);
      if (!existing) {
        throw new InvalidPlanError(`Plan "${planId}" does not exist.`);
      }
      validateSteps(steps);
      const updated: Plan = { ...existing, steps: [...steps] };
      plans.set(planId, updated);
      return updated;
    },

    async *executePlan(plan) {
      validateSteps(plan.steps);
      const ordered = topologicalOrder(plan.steps);
      const completed = new Set(
        plan.steps.filter(step => step.completed).map(step => step.id),
      );
      const nextSteps = [...plan.steps];

      for (const step of ordered) {
        if (completed.has(step.id)) continue;
        if (!step.dependencies.every(dependency => completed.has(dependency))) {
          throw new InvalidPlanError(
            `Step "${step.id}" cannot run before its dependencies.`,
          );
        }
        if (options.executeStep) {
          await options.executeStep(step, plan);
        }
        completed.add(step.id);
        const index = nextSteps.findIndex(
          candidate => candidate.id === step.id,
        );
        const completedStep: PlanStep = { ...step, completed: true };
        nextSteps[index] = completedStep;
        const updatedPlan: Plan = { ...plan, steps: [...nextSteps] };
        if (plans.has(plan.id)) plans.set(plan.id, updatedPlan);
        yield completedStep;
      }
    },
  };
}

export function createPlanningEngine(defaultPlanner?: Planner): PlanningEngine {
  const planners = new Map<string, Planner>();

  return {
    registerPlanner(name, planner) {
      if (!name) throw new Error('Planner name must be non-empty.');
      planners.set(name, planner);
    },

    getPlanner: name => planners.get(name),

    async createPlan(objective) {
      const planner =
        defaultPlanner ?? planners.values().next().value ?? undefined;
      if (!planner) throw new PlannerNotFoundError();
      return planner.createPlan(objective);
    },
  };
}
