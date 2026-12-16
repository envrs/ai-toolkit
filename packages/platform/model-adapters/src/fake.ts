import type {
  ModelMessage,
  ModelPort,
  ModelRequest,
  ModelResponse,
} from './types';

export interface ScriptedTurn {
  match?: (request: ModelRequest) => boolean;
  response:
    | ModelResponse
    | ((request: ModelRequest) => ModelResponse | Promise<ModelResponse>);
}

export interface FakeModelOptions {
  modelRef?: string;
  /** Ordered/scripted turns; falls back to `defaultResponse`. */
  turns?: ScriptedTurn[];
  defaultResponse?: ModelResponse;
}

const DEFAULT_RESPONSE: ModelResponse = {
  text: 'fake-model: no scripted response',
  finishReason: 'stop',
};

/**
 * Deterministic in-memory model for tests and local development. Never calls
 * a provider; useful for exercising agent loops, budgets and cancellation.
 */
export function createFakeModelPort(
  options: FakeModelOptions = {},
): ModelPort & {
  calls: ModelRequest[];
} {
  const modelRef = options.modelRef ?? 'fake:test-model';
  const calls: ModelRequest[] = [];
  let turnIndex = 0;

  return {
    modelRef,
    calls,
    async generate(request, signal) {
      calls.push(request);
      if (signal.aborted) {
        return { text: '', finishReason: 'cancelled' };
      }
      const scripted =
        options.turns?.[Math.min(turnIndex, (options.turns?.length ?? 1) - 1)];
      turnIndex++;
      if (scripted && (!scripted.match || scripted.match(request))) {
        return typeof scripted.response === 'function'
          ? scripted.response(request)
          : scripted.response;
      }
      return options.defaultResponse ?? DEFAULT_RESPONSE;
    },
  };
}

/** Helper: did the conversation already receive results for all tool calls? */
export function pendingToolCalls(messages: ModelMessage[]): boolean {
  const answered = new Set(
    messages
      .filter(m => m.role === 'tool' && m.toolCallId)
      .map(m => m.toolCallId),
  );
  const requested = new Set<string>();
  for (const m of messages) {
    if (m.role === 'assistant') {
      for (const call of m.toolCalls ?? []) requested.add(call.id);
    }
  }
  for (const id of requested) if (!answered.has(id)) return true;
  return false;
}
