import { describe, expect, it } from 'vitest';
import {
  TracingError,
  createInMemoryTracer,
  createTracingEngine,
} from './index';

describe('tracing', () => {
  it('starts and ends spans with parent linkage', async () => {
    const tracer = createInMemoryTracer();
    const root = await tracer.startSpan('root');
    const child = await tracer.startSpan('child', root.id);
    expect(child.parentId).toBe(root.id);
    await tracer.endSpan(child.id);
    const ended = await tracer.getSpan(child.id);
    expect(ended?.endTime).toEqual(expect.any(Number));
    expect(await tracer.listSpans()).toHaveLength(2);
  });
  it('validates missing spans and parents', async () => {
    const tracer = createInMemoryTracer();
    await expect(tracer.startSpan('x', 'missing')).rejects.toBeInstanceOf(
      TracingError,
    );
    await expect(tracer.endSpan('missing')).rejects.toThrow(TracingError);
  });
  it('engine delegates', async () => {
    const engine = createTracingEngine();
    const span = await engine.startSpan('op');
    await engine.endSpan(span.id);
    expect(engine.getTracer('default')).toBeDefined();
  });
});
