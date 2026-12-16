import { describe, expect, it, vi } from 'vitest';
import { EvaluationError, createEvaluationEngine } from './index';

const evaluation = {
  id: 'eval-1',
  name: 'accuracy',
  modelId: 'openai/gpt-4o',
  metrics: {},
  status: 'pending' as const,
};

describe('createEvaluationEngine', () => {
  it('runs the evaluator matching the evaluation name', async () => {
    const engine = createEvaluationEngine();
    const accuracy = vi.fn(async () => ({ score: 0.9 }));
    const other = vi.fn(async () => ({ score: 0.1 }));
    engine.registerEvaluator('accuracy', { evaluate: accuracy });
    engine.registerEvaluator('toxicity', { evaluate: other });

    expect(engine.getEvaluator('accuracy')?.evaluate).toBe(accuracy);
    expect(engine.listEvaluators()).toEqual(['accuracy', 'toxicity']);

    await expect(engine.run(evaluation)).resolves.toEqual({ score: 0.9 });
    expect(accuracy).toHaveBeenCalledWith(evaluation);
    expect(other).not.toHaveBeenCalled();
  });

  it('throws for unknown evaluators instead of returning empty metrics', async () => {
    const engine = createEvaluationEngine();
    await expect(engine.run(evaluation)).rejects.toBeInstanceOf(
      EvaluationError,
    );
  });

  it('rejects invalid registration and non-numeric metrics', async () => {
    const engine = createEvaluationEngine();
    expect(() =>
      engine.registerEvaluator('', { evaluate: async () => ({}) }),
    ).toThrow(EvaluationError);

    engine.registerEvaluator('accuracy', {
      evaluate: async () => ({ score: 'high' as never }),
    });
    await expect(engine.run(evaluation)).rejects.toThrow(/non-numeric/);

    expect(() =>
      engine.registerEvaluator('accuracy', { evaluate: async () => ({}) }),
    ).toThrow(/already registered/);
  });

  it('propagates evaluator failures', async () => {
    const engine = createEvaluationEngine();
    engine.registerEvaluator('accuracy', {
      evaluate: async () => {
        throw new Error('provider down');
      },
    });
    await expect(engine.run(evaluation)).rejects.toThrow('provider down');
  });
});
