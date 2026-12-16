import { createAgent } from '@ai-toolkit/agents';
import { MockLanguageModelV3 } from '@ai-toolkit/ai/test';
import { describe, expect, it, vi } from 'vitest';
import { createAgentLoop, createLoopEngine, LoopNotFoundError } from './index';

const usage = {
  inputTokens: {
    total: 3,
    noCache: 3,
    cacheRead: undefined,
    cacheWrite: undefined,
  },
  outputTokens: { total: 5, text: 5, reasoning: undefined },
};

function textModel(text: string) {
  return new MockLanguageModelV3({
    doGenerate: async () => ({
      content: [{ type: 'text' as const, text }],
      finishReason: { unified: 'stop' as const, raw: 'stop' },
      usage,
      warnings: [],
    }),
  });
}

function toolModel() {
  const responses = [
    {
      content: [
        {
          type: 'tool-call' as const,
          toolCallId: 'call-1',
          toolName: 'echo',
          input: JSON.stringify({ text: 'hi' }),
        },
      ],
      finishReason: { unified: 'tool-calls' as const, raw: 'tool-calls' },
      usage,
      warnings: [],
    },
    {
      content: [{ type: 'text' as const, text: 'final answer' }],
      finishReason: { unified: 'stop' as const, raw: 'stop' },
      usage,
      warnings: [],
    },
  ];
  return new MockLanguageModelV3({
    doGenerate: async () => responses.shift()!,
  });
}

describe('createAgentLoop', () => {
  it('yields a step for an agent run and stops when the agent responds', async () => {
    const agent = createAgent({ name: 'assistant', model: textModel('done') });
    const loop = createAgentLoop({ agent });

    const steps = [];
    for await (const step of loop.run('hello')) steps.push(step);

    expect(steps).toHaveLength(1);
    expect(steps[0]).toMatchObject({
      step: 1,
      action: { tool: 'respond', input: { prompt: 'hello' } },
      observation: { response: 'done', toolCalls: [] },
    });
  });

  it('records tool calls from the underlying agent loop', async () => {
    const agent = createAgent({
      name: 'assistant',
      model: toolModel(),
      tools: {
        echo: {
          description: 'Echo',
          inputSchema: {
            [Symbol.for('vercel.ai.schema')]: true,
            _type: undefined as never,
            jsonSchema: { type: 'object', properties: {} },
            validate: (value: unknown) => ({ success: true as const, value }),
          } as never,
          execute: async () => 'hi',
        },
      },
    });
    const loop = createAgentLoop({ agent });

    const steps = [];
    for await (const step of loop.run('hello')) steps.push(step);

    expect(steps[0]!.action).toEqual({ tool: 'echo', input: { text: 'hi' } });
    expect(steps[0]!.observation.toolCalls).toEqual(['echo']);
    expect(steps[0]!.observation.response).toBe('final answer');
  });

  it('iterates when shouldContinue requests another pass', async () => {
    const agent = createAgent({ name: 'assistant', model: textModel('draft') });
    const execute = vi.spyOn(agent, 'execute');
    const loop = createAgentLoop({
      agent,
      maxIterations: 3,
      shouldContinue: (_result, iteration) => iteration < 2,
      nextPrompt: (_input, result, iteration) =>
        `retry ${iteration}: ${result.output}`,
    });

    const steps = [];
    for await (const step of loop.run('start')) steps.push(step);

    expect(steps.map(step => step.step)).toEqual([1, 2]);
    expect(execute.mock.calls.map(call => call[0])).toEqual([
      'start',
      'retry 1: draft',
    ]);
  });

  it('respects maxIterations and stop()', async () => {
    const agent = createAgent({ name: 'assistant', model: textModel('') });
    const loop = createAgentLoop({
      agent,
      maxIterations: 2,
      shouldContinue: () => true,
    });
    const steps = [];
    for await (const step of loop.run('loop')) steps.push(step);
    expect(steps).toHaveLength(2);

    loop.stop();
    const afterStop = [];
    for await (const step of loop.run('loop')) afterStop.push(step);
    expect(afterStop).toEqual([]);
  });

  it('propagates failed agent runs', async () => {
    const model = new MockLanguageModelV3({
      doGenerate: async () => {
        throw new Error('boom');
      },
    });
    const agent = createAgent({ name: 'broken', model });
    const loop = createAgentLoop({ agent });

    const run = async () => {
      for await (const _step of loop.run('hi')) {
        // drain
      }
    };
    await expect(run()).rejects.toThrow('boom');
  });

  it('validates maxIterations', () => {
    const agent = createAgent({ name: 'a', model: textModel('x') });
    expect(() => createAgentLoop({ agent, maxIterations: 0 })).toThrow(
      RangeError,
    );
  });
});

describe('createLoopEngine', () => {
  it('registers and runs loops, throwing for unknown loops', async () => {
    const engine = createLoopEngine();
    const loop = createAgentLoop({
      agent: createAgent({ name: 'a', model: textModel('ok') }),
    });
    engine.registerLoop('default', loop);

    expect(engine.getLoop('default')).toBe(loop);
    const iterable = await engine.runLoop('default', 'hi');
    const steps = [];
    for await (const step of iterable) steps.push(step);
    expect(steps[0]!.observation.response).toBe('ok');

    await expect(engine.runLoop('missing', 'hi')).rejects.toBeInstanceOf(
      LoopNotFoundError,
    );
  });
});
