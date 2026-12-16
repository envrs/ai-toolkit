import { AITOOLKITError } from '@ai-toolkit/provider';

export type Context = {
  readonly id: string;
  readonly content: string;
  readonly metadata: Record<string, unknown>;
  readonly createdAt: number;
  readonly updatedAt: number;
};

export interface ContextStore {
  get(id: string): Context | undefined;
  set(context: Context): void;
  delete(id: string): void;
  list(filter?: { metadata?: Record<string, unknown> }): readonly Context[];
}

export interface ContextManager {
  create(content: string, metadata?: Record<string, unknown>): Context;
  retrieve(id: string): Context | undefined;
  update(id: string, content: string): void;
  delete(id: string): void;
  list(): readonly Context[];
}

export class ContextError extends AITOOLKITError {
  constructor(message: string) {
    super({ name: 'AI_ContextError', message });
  }
}

function clone(context: Context): Context {
  return { ...context, metadata: { ...context.metadata } };
}

function validateContext(context: Context): void {
  if (!context.id) throw new ContextError('Context id must be non-empty.');
  if (typeof context.content !== 'string') {
    throw new ContextError('Context content must be a string.');
  }
  if (
    !Number.isFinite(context.createdAt) ||
    !Number.isFinite(context.updatedAt)
  ) {
    throw new ContextError('Context timestamps must be finite numbers.');
  }
}

export function createContextStore(): ContextStore {
  const store = new Map<string, Context>();

  return {
    get: id => {
      const context = store.get(id);
      return context ? clone(context) : undefined;
    },
    set(context) {
      validateContext(context);
      store.set(context.id, clone(context));
    },
    delete: id => {
      store.delete(id);
    },
    list(filter) {
      const contexts = [...store.values()].map(clone);
      if (!filter?.metadata) return contexts;
      return contexts.filter(context =>
        Object.entries(filter.metadata!).every(
          ([key, value]) => context.metadata[key] === value,
        ),
      );
    },
  };
}

export function createContextManager(
  store: ContextStore = createContextStore(),
): ContextManager {
  let counter = 0;

  return {
    create(content, metadata = {}) {
      if (typeof content !== 'string') {
        throw new ContextError('Context content must be a string.');
      }
      const now = Date.now();
      const context: Context = {
        id: `ctx_${++counter}`,
        content,
        metadata: { ...metadata },
        createdAt: now,
        updatedAt: now,
      };
      store.set(context);
      return clone(context);
    },
    retrieve: id => store.get(id),
    update(id, content) {
      if (typeof content !== 'string') {
        throw new ContextError('Context content must be a string.');
      }
      const existing = store.get(id);
      if (!existing) throw new ContextError(`Context "${id}" not found.`);
      store.set({ ...existing, content, updatedAt: Date.now() });
    },
    delete(id) {
      store.delete(id);
    },
    list: () => store.list(),
  };
}
