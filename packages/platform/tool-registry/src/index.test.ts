import { describe, expect, it } from 'vitest';
import {
  createToolRegistry,
  createPolicyBroker,
  type ToolCapability,
} from './index';

const cap: ToolCapability = {
  id: 'filesystem.read_file',
  version: '1.0',
  description: 'read a file',
  inputSchema: { type: 'object' },
  risk: 'read',
  sandboxedOnly: true,
};

const execCap: ToolCapability = { ...cap, id: 'shell.exec', risk: 'execute' };
const secretCap: ToolCapability = { ...cap, id: 'secrets.get', risk: 'secret' };

describe('tool registry + broker', () => {
  it('registers and lists capabilities', () => {
    const reg = createToolRegistry([
      { capability: cap, handler: async () => ({ ok: true }) },
    ]);
    expect(reg.get('filesystem.read_file')?.capability.risk).toBe('read');
    expect(reg.list({ risk: 'read' })).toHaveLength(1);
  });

  it('allows read tools inside workspace', () => {
    const broker = createPolicyBroker({ workspaceRoot: '/ws' });
    const { decision } = broker.decide(
      {
        taskId: 't',
        invocationId: 'i',
        capabilityId: cap.id,
        input: {},
        resourcePath: '/ws/a.ts',
        principal: 'agent',
      },
      cap,
    );
    expect(decision.decision).toBe('allow');
    expect(broker.decisions()).toHaveLength(1);
  });

  it('denies paths outside workspace and secret tools for agents', () => {
    const broker = createPolicyBroker({ workspaceRoot: '/ws' });
    const outside = broker.decide(
      {
        taskId: 't',
        invocationId: 'i',
        capabilityId: cap.id,
        input: {},
        resourcePath: '/etc/passwd',
        principal: 'agent',
      },
      cap,
    );
    expect(outside.decision).toMatchObject({
      decision: 'deny',
      reasonCode: 'resource_outside_workspace',
    });
    const secret = broker.decide(
      {
        taskId: 't',
        invocationId: 'i',
        capabilityId: secretCap.id,
        input: {},
        principal: 'agent',
      },
      secretCap,
    );
    expect(secret.decision).toMatchObject({ decision: 'deny' });
    // Human principals may use secret tools.
    const human = broker.decide(
      {
        taskId: 't',
        invocationId: 'i',
        capabilityId: secretCap.id,
        input: {},
        principal: 'human',
      },
      secretCap,
    );
    expect(human.decision.decision).toBe('allow');
  });

  it('requires approval for execute tools by agents', () => {
    const broker = createPolicyBroker({});
    const { decision } = broker.decide(
      {
        taskId: 't',
        invocationId: 'i',
        capabilityId: execCap.id,
        input: {},
        principal: 'agent',
      },
      execCap,
    );
    expect(decision.decision).toBe('require_approval');
  });
});
