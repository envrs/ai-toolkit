import type { Agent, AgentResult } from '@ai-toolkit/agents';

export type Observation = {
  readonly toolCalls: readonly string[];
  readonly response: string;
  readonly metadata: Record<string, unknown>;
};

export type Action = {
  readonly tool: string;
  readonly input: Record<string, unknown>;
};

export type LoopStep = {
  readonly step: number;
  readonly observation: Observation;
  readonly action: Action;
};

export interface AgentLoop {
  run(input: string): AsyncIterable<LoopStep>;
  stop(): void;
}

export interface LoopEngine {
  registerLoop(name: string, loop: AgentLoop): void;
  getLoop(name: string): AgentLoop | undefined;
  runLoop(name: string, input: string): Promise<AsyncIterable<LoopStep>>;
}

export type AgentLoopOptions = {
  readonly agent: Agent;
  /** Upper bound on iterations. Default: 5. */
  readonly maxIterations?: number;
  /**
   * Decide whether another iteration should run after a completed iteration.
   * Defaults to continuing only when the agent produced no text output.
   */
  readonly shouldContinue?: (result: AgentResult, iteration: number) => boolean;
  /** Build the prompt for the next iteration. */
  readonly nextPrompt?: (
    input: string,
    result: AgentResult,
    iteration: number,
  ) => string;
};

export class LoopNotFoundError extends Error {
  readonly loopName: string;

  constructor({ loopName }: { loopName: string }) {
    super(`Loop "${loopName}" is not registered.`);
    this.name = 'AI_LoopNotFoundError';
    this.loopName = loopName;
  }
}

function toAction(result: AgentResult, prompt: string): Action {
  const firstCall = result.toolCalls[0];
  if (firstCall === undefined) {
    return { tool: 'respond', input: { prompt } };
  }
  const input =
    typeof firstCall.input === 'object' && firstCall.input !== null
      ? (firstCall.input as Record<string, unknown>)
      : { value: firstCall.input };
  return { tool: firstCall.toolName, input };
}

export function createAgentLoop(options: AgentLoopOptions): AgentLoop {
  const maxIterations = options.maxIterations ?? 5;
  if (!Number.isInteger(maxIterations) || maxIterations < 1) {
    throw new RangeError('maxIterations must be a positive integer.');
  }

  let stopped = false;

  return {
    async *run(input) {
      let prompt = input;

      for (let step = 1; step <= maxIterations; step++) {
        if (stopped) return;

        const result = await options.agent.execute(prompt);
        if (result.status === 'aborted') return;
        if (result.status === 'failed') {
          throw result.error ?? new Error('Agent loop failed.');
        }

        yield {
          step,
          action: toAction(result, prompt),
          observation: {
            toolCalls: result.toolCalls.map(call => call.toolName),
            response: result.output,
            metadata: {
              status: result.status,
              agentSteps: result.steps,
              usage: result.usage,
              finishReason: result.finishReason,
            },
          },
        };

        const shouldContinue = options.shouldContinue
          ? options.shouldContinue(result, step)
          : result.output.length === 0;
        if (!shouldContinue || step === maxIterations) break;

        prompt = options.nextPrompt
          ? options.nextPrompt(input, result, step)
          : `${input}\n\nPrevious response:\n${result.output}`;
      }
    },

    stop() {
      stopped = true;
      options.agent.stop();
    },
  };
}

export function createLoopEngine(): LoopEngine {
  const loops = new Map<string, AgentLoop>();

  return {
    registerLoop: (name, loop) => {
      if (!name) throw new Error('Loop name must be non-empty.');
      loops.set(name, loop);
    },
    getLoop: name => loops.get(name),
    runLoop: async (name, input) => {
      const loop = loops.get(name);
      if (!loop) throw new LoopNotFoundError({ loopName: name });
      return loop.run(input);
    },
  };
}
