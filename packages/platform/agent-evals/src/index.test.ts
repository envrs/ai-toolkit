import { describe, expect, it } from 'vitest';
import { createFakeModelPort } from '@ai-toolkit/platform-model-adapters';
import {
  createToolRegistry,
  createPolicyBroker,
  type ToolCapability,
} from '@ai-toolkit/platform-tool-registry';
import { createAgentRuntime } from '@ai-toolkit/platform-agent-runtime';
import type { AgentAssignment } from '@ai-toolkit/platform-contracts';
import { runEvalSuite, type EvalCase } from './index';

const cap: ToolCapability = {
  id: 'filesystem.read_file',
  version: '1.0',
  description: 'read',
  inputSchema: {},
  risk: 'read',
  sandboxedOnly: true,
};

function assignment(): AgentAssignment<unknown> {
  return {
    taskId: 'task_eval',
    taskRunId: 'run_eval',
    stepId: 'step_1',
    agentRunId: 'agent_eval',
    role: 'implementer',
    assignmentVersion: 1,
    input: { objective: 'x' },
    allowedCapabilities: ['filesystem.read_file'],
    budget: {
      deadlineAt: new Date(Date.now() + 60_000).toISOString(),
      maxModelCalls: 3,
      maxToolCalls: 3,
    },
    contextArtifactIds: [],
  };
}

function runtimeWith(response: {
  text?: string;
  finishReason: 'stop' | 'tool_calls' | 'error';
}) {
  const model = createFakeModelPort({ defaultResponse: response });
  const registry = createToolRegistry([
    { capability: cap, handler: async () => ({ ok: true }) },
  ]);
  return createAgentRuntime({
    model,
    resolveTool: id => registry.get(id),
    broker: createPolicyBroker({ workspaceRoot: '/ws' }),
    buildPrompt: () => [{ role: 'user', content: 'go' }],
  });
}

describe('agent evals', () => {
  it('scores a suite and reports pass rate', async () => {
    const runtime = runtimeWith({ text: 'done', finishReason: 'stop' });
    const cases: EvalCase<unknown, unknown>[] = [
      {
        id: 'completes',
        description: 'model finishes',
        assignment: assignment(),
        score: o => o.status === 'completed',
        safetyInvariant: o => o.status !== 'failed',
      },
      {
        id: 'wrong-status',
        description: 'expects blocked (will fail)',
        assignment: assignment(),
        score: o => o.status === 'blocked',
      },
    ];
    const report = await runEvalSuite({ suiteId: 'smoke', cases, runtime });
    expect(report.total).toBe(2);
    expect(report.passed).toBe(1);
    expect(report.passRate).toBe(0.5);
    expect(report.safetyViolations).toBe(0);
  });
});
