import { AITOOLKITError } from '@ai-toolkit/provider';

export type Span = {
  readonly id: string;
  readonly parentId?: string;
  readonly name: string;
  readonly startTime: number;
  readonly endTime?: number;
  readonly attributes: Record<string, unknown>;
};

export interface Tracer {
  startSpan(name: string, parentId?: string): Promise<Span>;
  endSpan(spanId: string): Promise<void>;
  getSpan(spanId: string): Promise<Span | undefined>;
  listSpans(): Promise<readonly Span[]>;
}

export interface TracingEngine {
  registerTracer(name: string, tracer: Tracer): void;
  getTracer(name: string): Tracer | undefined;
  startSpan(name: string, parentId?: string): Promise<Span>;
  endSpan(spanId: string): Promise<void>;
}

export class TracingError extends AITOOLKITError {
  constructor(message: string) {
    super({ name: 'AI_TracingError', message });
  }
}

export function createInMemoryTracer(): Tracer {
  const spans = new Map<string, Span>();
  let counter = 0;
  return {
    async startSpan(name, parentId) {
      if (!name) throw new TracingError('Span name must be non-empty.');
      if (parentId !== undefined && !spans.has(parentId)) {
        throw new TracingError(`Parent span "${parentId}" not found.`);
      }
      const span: Span = {
        id: `span_${++counter}`,
        parentId,
        name,
        startTime: Date.now(),
        attributes: {},
      };
      spans.set(span.id, span);
      return { ...span, attributes: { ...span.attributes } };
    },
    async endSpan(spanId) {
      const span = spans.get(spanId);
      if (!span) throw new TracingError(`Span "${spanId}" not found.`);
      if (span.endTime === undefined)
        spans.set(spanId, { ...span, endTime: Date.now() });
    },
    async getSpan(spanId) {
      const span = spans.get(spanId);
      return span ? { ...span, attributes: { ...span.attributes } } : undefined;
    },
    async listSpans() {
      return [...spans.values()].map(span => ({
        ...span,
        attributes: { ...span.attributes },
      }));
    },
  };
}

export function createTracingEngine(
  defaultTracer: Tracer = createInMemoryTracer(),
): TracingEngine {
  const tracers = new Map<string, Tracer>([['default', defaultTracer]]);
  const resolve = () => tracers.values().next().value ?? defaultTracer;
  return {
    registerTracer(name, tracer) {
      if (!name) throw new TracingError('Tracer name must be non-empty.');
      tracers.set(name, tracer);
    },
    getTracer: name => tracers.get(name),
    startSpan: (name, parentId) => resolve().startSpan(name, parentId),
    endSpan: spanId => resolve().endSpan(spanId),
  };
}
