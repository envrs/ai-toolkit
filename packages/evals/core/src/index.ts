export type Evaluation = {
  readonly id: string;
  readonly name: string;
  readonly modelId: string;
  readonly metrics: Record<string, number>;
  readonly status: 'pending' | 'running' | 'completed' | 'failed';
};

export interface Evaluator {
  evaluate(evaluation: Evaluation): Promise<Record<string, number>>;
}

export interface EvaluationEngine {
  registerEvaluator(name: string, evaluator: Evaluator): void;
  getEvaluator(name: string): Evaluator | undefined;
  listEvaluators(): readonly string[];
  run(evaluation: Evaluation): Promise<Record<string, number>>;
}

export class EvaluationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AI_EvaluationError';
  }
}

export function createEvaluationEngine(): EvaluationEngine {
  const evaluators = new Map<string, Evaluator>();

  return {
    registerEvaluator(name, evaluator) {
      if (!name) throw new EvaluationError('Evaluator name must be non-empty.');
      if (evaluators.has(name)) {
        throw new EvaluationError(`Evaluator "${name}" is already registered.`);
      }
      evaluators.set(name, evaluator);
    },

    getEvaluator: name => evaluators.get(name),

    listEvaluators: () => [...evaluators.keys()],

    async run(evaluation) {
      const evaluator = evaluators.get(evaluation.name);
      if (!evaluator) {
        throw new EvaluationError(
          `Evaluator "${evaluation.name}" is not registered.`,
        );
      }
      const metrics = await evaluator.evaluate(evaluation);
      if (typeof metrics !== 'object' || metrics === null) {
        throw new EvaluationError('Evaluator must return a metrics object.');
      }
      for (const [metric, value] of Object.entries(metrics)) {
        if (typeof value !== 'number' || !Number.isFinite(value)) {
          throw new EvaluationError(
            `Evaluator "${evaluation.name}" returned non-numeric metric "${metric}".`,
          );
        }
      }
      return metrics;
    },
  };
}
