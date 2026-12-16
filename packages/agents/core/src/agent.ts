import {
  gateway,
  stepCountIs,
  ToolLoopAgent,
  type LanguageModel,
  type StopCondition,
  type ToolLoopAgentSettings,
  type ToolSet,
} from '@ai-toolkit/ai';
import { AITOOLKITError } from '@ai-toolkit/provider';

/**
 * Agent runtime built on `ai-toolkit`'s `ToolLoopAgent`.
 *
 * This package deliberately delegates model calls, the tool-calling loop, and
 * stopping to the tested core implementation rather than maintaining a second
 * agent runtime. What it adds is the platform-facing lifecycle: model
 * resolution from `modelId`, abortable runs, and a structured result that
 * reports failures and token usage instead of fabricating an empty success.
 */

const agentConfigErrorMarker = 'vercel.ai.error.AI_AgentConfigurationError';
const agentConfigErrorSymbol = Symbol.for(agentConfigErrorMarker);

export class AgentConfigurationError extends AITOOLKITError {
  private readonly [agentConfigErrorSymbol] = true;

  constructor({ message }: { message: string }) {
    super({ name: 'AI_AgentConfigurationError', message });
  }

  static isInstance(error: unknown): error is AgentConfigurationError {
    return AITOOLKITError.hasMarker(error, agentConfigErrorMarker);
  }
}

export type AgentStatus =
  | 'idle'
  | 'running'
  | 'completed'
  | 'failed'
  | 'aborted';

export type AgentToolCall = {
  readonly toolCallId: string;
  readonly toolName: string;
  readonly input: unknown;
};

export type AgentUsage = {
  readonly inputTokens: number | undefined;
  readonly outputTokens: number | undefined;
  readonly totalTokens: number | undefined;
};

export type AgentResult = {
  readonly agentId: string;
  readonly status: AgentStatus;
  /** Final assistant text (empty when the run failed or was aborted). */
  readonly output: string;
  /** Number of model steps taken. */
  readonly steps: number;
  readonly toolCalls: readonly AgentToolCall[];
  readonly usage?: AgentUsage;
  readonly finishReason?: string;
  readonly error?: Error;
};

export type AgentConfig = {
  /** Identifier used as `agentId` in results and in the agent registry. */
  readonly name: string;
  readonly description?: string;
  readonly instructions?: string;
  /** Explicit language model. Takes precedence over `modelId`. */
  readonly model?: LanguageModel;
  /**
   * Model identifier resolved at run time via `AI_TOOLKIT_DEFAULT_PROVIDER`
   * or the AI Gateway (e.g. `'openai/gpt-4o'`).
   */
  readonly modelId?: string;
  readonly tools?: ToolSet;
  /** Maximum model steps per run. Default: 20. */
  readonly maxSteps?: number;
  readonly stopWhen?:
    | StopCondition<ToolSet>
    | readonly StopCondition<ToolSet>[];
  readonly temperature?: number;
  readonly topP?: number;
  readonly maxOutputTokens?: number;
  readonly onStepFinish?: ToolLoopAgentSettings<
    never,
    ToolSet,
    never
  >['onStepFinish'];
};

export type AgentRunOptions = {
  readonly abortSignal?: AbortSignal;
  readonly timeout?: number;
};

export interface Agent {
  readonly name: string;
  execute(input: string, options?: AgentRunOptions): Promise<AgentResult>;
  /**
   * Streams assistant text deltas. Errors (including aborts) are thrown to the
   * consumer of the iterable.
   */
  stream(input: string, options?: AgentRunOptions): AsyncIterable<string>;
  /** Abort the run currently in flight, if any. */
  stop(): void;
}

function resolveModel(config: AgentConfig): LanguageModel {
  if (config.model !== undefined) {
    return config.model;
  }

  const modelId = config.modelId;
  if (modelId === undefined || modelId === '') {
    throw new AgentConfigurationError({
      message: `Agent "${config.name}" requires either a "model" or a "modelId".`,
    });
  }

  const defaultProvider = globalThis.AI_TOOLKIT_DEFAULT_PROVIDER;
  if (defaultProvider?.languageModel !== undefined) {
    return defaultProvider.languageModel(modelId);
  }

  return gateway.languageModel(
    modelId as Parameters<typeof gateway.languageModel>[0],
  );
}

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}

function validateConfig(config: AgentConfig): void {
  if (!config.name || config.name.trim() === '') {
    throw new AgentConfigurationError({
      message: 'Agent "name" must be a non-empty string.',
    });
  }
  if (config.model === undefined && !config.modelId) {
    throw new AgentConfigurationError({
      message: `Agent "${config.name}" requires either a "model" or a "modelId".`,
    });
  }
  if (
    config.maxSteps !== undefined &&
    (!Number.isInteger(config.maxSteps) || config.maxSteps < 1)
  ) {
    throw new AgentConfigurationError({
      message: `Agent "${config.name}" maxSteps must be a positive integer.`,
    });
  }
  if (
    config.modelId !== undefined &&
    config.modelId.trim() === '' &&
    config.model === undefined
  ) {
    throw new AgentConfigurationError({
      message: `Agent "${config.name}" modelId must be a non-empty string.`,
    });
  }
}

export function createAgent(config: AgentConfig): Agent {
  validateConfig(config);

  let activeController: AbortController | undefined;

  function createLoopAgent(): ToolLoopAgent<never, ToolSet, never> {
    const stopWhen = config.stopWhen
      ? Array.isArray(config.stopWhen)
        ? [...config.stopWhen]
        : [config.stopWhen as StopCondition<ToolSet>]
      : stepCountIs(config.maxSteps ?? 20);

    return new ToolLoopAgent<never, ToolSet, never>({
      id: config.name,
      model: resolveModel(config),
      instructions: config.instructions,
      tools: config.tools,
      stopWhen,
      temperature: config.temperature,
      topP: config.topP,
      maxOutputTokens: config.maxOutputTokens,
      onStepFinish: config.onStepFinish,
    });
  }

  function startRun(options?: AgentRunOptions): {
    controller: AbortController;
    finish: () => void;
  } {
    const controller = new AbortController();
    const external = options?.abortSignal;
    const onExternalAbort = () => controller.abort(external?.reason);

    if (external) {
      if (external.aborted) {
        controller.abort(external.reason);
      } else {
        external.addEventListener('abort', onExternalAbort, { once: true });
      }
    }

    const previous = activeController;
    activeController = controller;

    return {
      controller,
      finish() {
        external?.removeEventListener('abort', onExternalAbort);
        if (activeController === controller) {
          activeController = previous;
        }
      },
    };
  }

  return {
    name: config.name,

    async execute(input, options) {
      const { controller, finish } = startRun(options);
      try {
        const result = await createLoopAgent().generate({
          prompt: input,
          abortSignal: controller.signal,
          timeout: options?.timeout,
        });

        return {
          agentId: config.name,
          status: 'completed',
          output: result.text,
          steps: result.steps.length,
          toolCalls: result.steps.flatMap(step =>
            step.toolCalls.map(call => ({
              toolCallId: call.toolCallId,
              toolName: call.toolName,
              input: 'input' in call ? call.input : undefined,
            })),
          ),
          usage: {
            inputTokens: result.totalUsage.inputTokens,
            outputTokens: result.totalUsage.outputTokens,
            totalTokens: result.totalUsage.totalTokens,
          },
          finishReason: result.finishReason,
        };
      } catch (error) {
        return {
          agentId: config.name,
          status: controller.signal.aborted ? 'aborted' : 'failed',
          output: '',
          steps: 0,
          toolCalls: [],
          error: toError(error),
        };
      } finally {
        finish();
      }
    },

    async *stream(input, options) {
      const { controller, finish } = startRun(options);
      try {
        const result = await createLoopAgent().stream({
          prompt: input,
          abortSignal: controller.signal,
          timeout: options?.timeout,
        });

        for await (const delta of result.textStream) {
          yield delta;
        }
      } catch (error) {
        if (controller.signal.aborted) {
          const abortError = toError(error);
          if (abortError.name !== 'AbortError') {
            const wrapped = new Error(
              `Agent stream aborted${abortError.message ? `: ${abortError.message}` : '.'}`,
            );
            wrapped.name = 'AbortError';
            throw wrapped;
          }
        }
        throw error;
      } finally {
        finish();
      }
    },

    stop() {
      activeController?.abort();
    },
  };
}
