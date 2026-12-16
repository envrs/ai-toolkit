import {
  convertArrayToReadableStream,
  MockLanguageModelV3,
} from '@ai-toolkit/ai/test';
import type { LanguageModelV3CallOptions } from '@ai-toolkit/provider';
import { jsonSchema, tool } from '@ai-toolkit/provider-utils';
import { describe, expect, it, vi } from 'vitest';
import {
  AgentConfigurationError,
  createAgent,
  createAgentRegistry,
} from './index';

const usage = {
  inputTokens: {
    total: 3,
    noCache: 3,
    cacheRead: undefined,
    cacheWrite: undefined,
  },
  outputTokens: {
    total: 10,
    text: 10,
    reasoning: undefined,
  },
};

function textResponse(text: string) {
  return {
    content: [{ type: 'text' as const, text }],
    finishReason: { unified: 'stop' as const, raw: 'stop' },
    usage,
    warnings: [],
  };
}

function toolCallResponse(toolName: string, input: Record<string, unknown>) {
  return {
    content: [
      {
        type: 'tool-call' as const,
        toolCallId: 'call-1',
        toolName,
        input: JSON.stringify(input),
      },
    ],
    finishReason: { unified: 'tool-calls' as const, raw: 'tool-calls' },
    usage,
    warnings: [],
  };
}

describe('createAgent', () => {
  it('runs a prompt against the configured model and reports usage', async () => {
    const model = new MockLanguageModelV3({
      doGenerate: async () => textResponse('Hello from the agent'),
    });
    const agent = createAgent({
      name: 'assistant',
      instructions: 'Be helpful.',
      model,
    });

    const result = await agent.execute('Hi');

    expect(result).toMatchObject({
      agentId: 'assistant',
      status: 'completed',
      output: 'Hello from the agent',
      steps: 1,
      finishReason: 'stop',
    });
    expect(result.toolCalls).toEqual([]);
    expect(result.usage).toEqual({
      inputTokens: 3,
      outputTokens: 10,
      totalTokens: 13,
    });
    expect(result.error).toBeUndefined();
  });

  it('executes tool calls through the tool loop and feeds results back to the model', async () => {
    const add = vi.fn(
      async (input: { a: number; b: number }) => input.a + input.b,
    );
    const responses = [
      toolCallResponse('add', { a: 2, b: 3 }),
      textResponse('The sum is 5'),
    ];
    const model = new MockLanguageModelV3({
      doGenerate: async () => responses.shift()!,
    });
    const agent = createAgent({
      name: 'calculator',
      model,
      tools: {
        add: tool({
          description: 'Add two numbers',
          inputSchema: jsonSchema<{ a: number; b: number }>({
            type: 'object',
            properties: { a: { type: 'number' }, b: { type: 'number' } },
            required: ['a', 'b'],
            additionalProperties: false,
          }),
          execute: add,
        }),
      },
    });

    const result = await agent.execute('What is 2 + 3?');

    expect(add).toHaveBeenCalledTimes(1);
    expect(add.mock.calls[0]![0]).toEqual({ a: 2, b: 3 });
    expect(result.status).toBe('completed');
    expect(result.output).toBe('The sum is 5');
    expect(result.steps).toBe(2);
    expect(result.toolCalls).toEqual([
      { toolCallId: 'call-1', toolName: 'add', input: { a: 2, b: 3 } },
    ]);
  });

  it('resolves a model from modelId using a default provider', async () => {
    const model = new MockLanguageModelV3({
      doGenerate: async () => textResponse('resolved'),
    });
    const languageModel = vi.fn(() => model);
    const previous = globalThis.AI_TOOLKIT_DEFAULT_PROVIDER;
    globalThis.AI_TOOLKIT_DEFAULT_PROVIDER = {
      languageModel,
    } as never;
    try {
      const agent = createAgent({
        name: 'resolver',
        modelId: 'test/model',
      });
      const result = await agent.execute('hi');

      expect(languageModel).toHaveBeenCalledWith('test/model');
      expect(result.output).toBe('resolved');
    } finally {
      globalThis.AI_TOOLKIT_DEFAULT_PROVIDER = previous;
    }
  });

  it('validates configuration', () => {
    expect(() =>
      createAgent({ name: '', model: new MockLanguageModelV3({}) }),
    ).toThrow(AgentConfigurationError);
    try {
      createAgent({ name: 'no-model' });
    } catch (error) {
      expect(AgentConfigurationError.isInstance(error)).toBe(true);
    }
    expect(() =>
      createAgent({
        name: 'bad-steps',
        model: new MockLanguageModelV3({}),
        maxSteps: 0,
      }),
    ).toThrow(AgentConfigurationError);
  });

  it('returns failed status with the error instead of throwing when the model fails', async () => {
    const model = new MockLanguageModelV3({
      doGenerate: async () => {
        throw new Error('model unavailable');
      },
    });
    const agent = createAgent({ name: 'flaky', model });

    const result = await agent.execute('hi');

    expect(result.status).toBe('failed');
    expect(result.output).toBe('');
    expect(result.error?.message).toContain('model unavailable');
  });

  it('stops an in-flight run and reports aborted status', async () => {
    const model = new MockLanguageModelV3({
      doGenerate: async ({ abortSignal }) =>
        new Promise((_resolve, reject) => {
          abortSignal?.addEventListener('abort', () =>
            reject(new Error('aborted')),
          );
        }),
    });
    const agent = createAgent({ name: 'slow', model });

    const pending = agent.execute('hi');
    await new Promise(resolve => setTimeout(resolve, 5));
    agent.stop();
    const result = await pending;

    expect(result.status).toBe('aborted');
    expect(result.output).toBe('');
  });

  it('streams assistant text deltas', async () => {
    const model = new MockLanguageModelV3({
      doStream: async () => ({
        stream: convertArrayToReadableStream([
          { type: 'stream-start', warnings: [] },
          {
            type: 'response-metadata',
            id: 'id-0',
            modelId: 'mock-model-id',
            timestamp: new Date(0),
          },
          { type: 'text-start', id: '1' },
          { type: 'text-delta', id: '1', delta: 'Hello' },
          { type: 'text-delta', id: '1', delta: ', ' },
          { type: 'text-delta', id: '1', delta: 'world!' },
          { type: 'text-end', id: '1' },
          {
            type: 'finish',
            finishReason: { unified: 'stop', raw: 'stop' },
            usage,
          },
        ]),
      }),
    });
    const agent = createAgent({ name: 'streamer', model });

    const chunks: string[] = [];
    for await (const delta of agent.stream('hi')) {
      chunks.push(delta);
    }

    expect(chunks).toEqual(['Hello', ', ', 'world!']);
  });

  it('passes generation settings through to the model', async () => {
    const doGenerate = vi.fn(async (_options: LanguageModelV3CallOptions) =>
      textResponse('ok'),
    );
    const model = new MockLanguageModelV3({ doGenerate });
    const agent = createAgent({
      name: 'configured',
      model,
      instructions: 'Be brief.',
      temperature: 0.2,
      topP: 0.9,
      maxOutputTokens: 128,
    });

    await agent.execute('hi');

    const call = doGenerate.mock.calls[0]![0];
    expect(call.temperature).toBe(0.2);
    expect(call.topP).toBe(0.9);
    expect(call.maxOutputTokens).toBe(128);
  });
});

describe('createAgentRegistry', () => {
  it('registers, looks up, lists, and removes agents', () => {
    const registry = createAgentRegistry();
    const agent = createAgent({
      name: 'one',
      model: new MockLanguageModelV3({}),
    });

    registry.registerAgent('one', agent);
    expect(registry.hasAgent('one')).toBe(true);
    expect(registry.getAgent('one')).toBe(agent);
    expect(registry.listAgents()).toEqual([agent]);
    expect(registry.removeAgent('one')).toBe(true);
    expect(registry.removeAgent('one')).toBe(false);
    expect(registry.listAgents()).toEqual([]);
  });
});
