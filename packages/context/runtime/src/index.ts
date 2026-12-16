import { AITOOLKITError } from '@ai-toolkit/provider';

export type RuntimeContext = {
  readonly executionId: string;
  readonly state: Record<string, unknown>;
  readonly startTime: number;
  readonly endTime?: number;
  readonly contextStack: string[];
};

export interface RuntimeTracker {
  start(executionId: string): void;
  track(executionId: string, state: Record<string, unknown>): void;
  end(executionId: string): void;
  getContext(executionId: string): RuntimeContext | undefined;
  listContexts(): readonly RuntimeContext[];
}

export interface RuntimeContextManager {
  createContext(): string;
  trackState(executionId: string, state: Record<string, unknown>): void;
  getContext(executionId: string): RuntimeContext | undefined;
  closeContext(executionId: string): void;
  listContexts(): readonly RuntimeContext[];
}

export class RuntimeContextError extends AITOOLKITError {
  constructor(message: string) {
    super({ name: 'AI_RuntimeContextError', message });
  }
}

function clone(context: RuntimeContext): RuntimeContext {
  return {
    ...context,
    state: { ...context.state },
    contextStack: [...context.contextStack],
  };
}

function validateState(state: Record<string, unknown>): void {
  if (typeof state !== 'object' || state === null || Array.isArray(state)) {
    throw new RuntimeContextError('Runtime state must be a plain object.');
  }
}

export function createRuntimeTracker(): RuntimeTracker {
  const contexts = new Map<string, RuntimeContext>();

  return {
    start(executionId) {
      if (!executionId) {
        throw new RuntimeContextError('Execution id must be non-empty.');
      }
      if (contexts.has(executionId)) {
        throw new RuntimeContextError(
          `Runtime context "${executionId}" already exists.`,
        );
      }
      contexts.set(executionId, {
        executionId,
        state: {},
        startTime: Date.now(),
        contextStack: [],
      });
    },
    track(executionId, state) {
      validateState(state);
      const context = contexts.get(executionId);
      if (!context) {
        throw new RuntimeContextError(
          `Runtime context "${executionId}" not found.`,
        );
      }
      if (context.endTime !== undefined) {
        throw new RuntimeContextError(
          `Runtime context "${executionId}" is already closed.`,
        );
      }
      contexts.set(executionId, {
        ...context,
        state: { ...context.state, ...state },
      });
    },
    end(executionId) {
      const context = contexts.get(executionId);
      if (!context) {
        throw new RuntimeContextError(
          `Runtime context "${executionId}" not found.`,
        );
      }
      if (context.endTime !== undefined) return;
      contexts.set(executionId, { ...context, endTime: Date.now() });
    },
    getContext(executionId) {
      const context = contexts.get(executionId);
      return context ? clone(context) : undefined;
    },
    listContexts: () => [...contexts.values()].map(clone),
  };
}

export function createRuntimeContextManager(): RuntimeContextManager {
  const tracker = createRuntimeTracker();
  let counter = 0;

  return {
    createContext: () => {
      const id = `exec_${++counter}`;
      tracker.start(id);
      return id;
    },
    trackState: (executionId, state) => tracker.track(executionId, state),
    getContext: executionId => tracker.getContext(executionId),
    closeContext: executionId => tracker.end(executionId),
    listContexts: () => tracker.listContexts(),
  };
}
