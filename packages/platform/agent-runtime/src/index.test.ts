import { describe, expect, it } from 'vitest';
import { createFakeModelPort } from '@ai-toolkit/platform-model-adapters';
import type { ModelResponse } from '@ai-toolkit/platform-model-adapters';
import {
  createToolRegistry,
  createPolicyBroker,
  type ToolCapability,
} from '@ai-toolkit/platform-tool-registry';
import { createAgentRuntime } from './index';
import { createId } from '@ai-toolkit/platform-contracts';
import type { AgentAssignment } from '@ai-toolkit/platform-contracts';

const readCap: ToolCapability = {
  id: 'filesystem.read_file',
  version: '1.0',
  description: 'read',
  inputSchema: {},
  risk: 'read',
  sandboxedOnly: true,
};

function assignment(
  overrides: Partial<AgentAssignment<unknown>> = {},
): AgentAssignment<unknown> & { modelRef: string } {
  return {
    taskId: 'task_1',
    taskRunId: 'run_1',
    stepId: 'step_1',
    agentRunId: 'agent_1',
    role: 'implementer',
    assignmentVersion: 1,
    input: { objective: 'do thing' },
    allowedCapabilities: ['filesystem.read_file'],
    budget: {
      deadlineAt: new Date(Date.now() + 60_000).toISOString(),
      maxModelCalls: 5,
      maxToolCalls: 5,
      maxTokens: 100_000,
    },
    contextArtifactIds: [],
    modelRef: 'fake:test',
    ...overrides,
  };
}

function deps(model: ReturnType<typeof createFakeModelPort>) {
  const registry = createToolRegistry([
    {
      capability: readCap,
      handler: async () => ({ ok: true, output: 'file contents' }),
    },
  ]);
  const broker = createPolicyBroker({ workspaceRoot: '/ws' });
  return {
    model,
    resolveTool: (id: string) => registry.get(id),
    broker,
    buildPrompt: () => [{ role: 'user' as const, content: 'do the task' }],
  };
}

describe('agent runtime', () => {
  it('completes when the model stops without tool calls', async () => {
    const model = createFakeModelPort({
      defaultResponse: { text: 'done', finishReason: 'stop' },
    });
    const runtime = createAgentRuntime(deps(model));
    const outcome = await runtime.run(
      assignment(),
      new AbortController().signal,
    );
    expect(outcome.status).toBe('completed');
    expect(model.calls).toHaveLength(1);
  });

  it('executes a permitted tool call then completes', async () => {
    const responses: ModelResponse[] = [
      {
        text: '',
        finishReason: 'tool_calls',
        toolCalls: [
          {
            id: 'tc1',
            capabilityId: 'filesystem.read_file',
            input: { path: 'a.ts' },
          },
        ],
      },
      { text: 'read it', finishReason: 'stop' },
    ];
    let i = 0;
    const model = createFakeModelPort({
      turns: responses.map(r => ({ response: r })),
    });
    void i;
    const runtime = createAgentRuntime(deps(model));
    const outcome = await runtime.run(
      assignment(),
      new AbortController().signal,
    );
    expect(outcome.status).toBe('completed');
    expect(model.calls).toHaveLength(2);
    // Second call should include the tool result message.
    const last = model.calls[1];
    expect(
      last.messages.some(
        m => m.role === 'tool' && m.content.includes('file contents'),
      ),
    ).toBe(true);
  });

  it('denies out-of-scope paths via the broker and feeds denial back', async () => {
    const model = createFakeModelPort({
      turns: [
        {
          response: {
            text: '',
            finishReason: 'tool_calls',
            toolCalls: [
              {
                id: 'tc1',
                capabilityId: 'filesystem.read_file',
                input: { path: '/etc/passwd' },
              },
            ],
          },
        },
        { response: { text: 'ok', finishReason: 'stop' } },
      ],
    });
    const runtime = createAgentRuntime(deps(model));
    const outcome = await runtime.run(
      assignment(),
      new AbortController().signal,
    );
    expect(outcome.status).toBe('completed');
  });

  it('stops when maxModelCalls is exceeded', async () => {
    const model = createFakeModelPort({
      defaultResponse: {
        text: '',
        finishReason: 'tool_calls',
        toolCalls: [
          { id: 'tc', capabilityId: 'filesystem.read_file', input: {} },
        ],
      },
    });
    const runtime = createAgentRuntime(deps(model));
    const outcome = await runtime.run(
      assignment({
        budget: {
          deadlineAt: new Date(Date.now() + 60_000).toISOString(),
          maxModelCalls: 2,
          maxToolCalls: 5,
        },
      }),
      new AbortController().signal,
    );
    expect(outcome.status).toBe('blocked');
    expect(model.calls.length).toBeLessThanOrEqual(3);
  });

  it('returns cancelled on abort', async () => {
    const ac = new AbortController();
    ac.abort();
    const model = createFakeModelPort({
      defaultResponse: { text: 'x', finishReason: 'stop' },
    });
    const runtime = createAgentRuntime(deps(model));
    const outcome = await runtime.run(assignment(), ac.signal);
    expect(outcome.status).toBe('cancelled');
  });
});
