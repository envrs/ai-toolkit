import { createId, type PolicyDecision } from '@ai-toolkit/platform-contracts';
import type {
  PolicyDecisionRecord,
  PolicyEngine,
  PolicyRequest,
  ToolCapability,
} from './types';

export interface BrokerOptions {
  /** Custom policy engine; defaults to the built-in risk/scope engine below. */
  engine?: PolicyEngine;
  /** Workspace root used to scope filesystem-touching calls. */
  workspaceRoot?: string;
  /** Capability ids that always require human approval regardless of risk. */
  requireApprovalFor?: string[];
  now?: () => Date;
}

export interface BrokerResult {
  decision: PolicyDecision;
  record: PolicyDecisionRecord;
}

function defaultEngine(options: BrokerOptions): PolicyEngine {
  const now = options.now ?? (() => new Date());
  return {
    decide(request: PolicyRequest, capability: ToolCapability): PolicyDecision {
      const decisionId = createId('pdec');
      // Hard deny: agent principals may never invoke 'secret' tools.
      if (capability.risk === 'secret' && request.principal !== 'human') {
        return {
          decision: 'deny',
          decisionId,
          reasonCode: 'secret_tool_agent_denied',
        };
      }
      // Scope check: resource paths must stay inside the workspace.
      if (
        options.workspaceRoot &&
        request.resourcePath &&
        !request.resourcePath.startsWith(options.workspaceRoot)
      ) {
        return {
          decision: 'deny',
          decisionId,
          reasonCode: 'resource_outside_workspace',
        };
      }
      // Explicit approval list or high-risk execution by an agent → approval.
      if (
        options.requireApprovalFor?.includes(capability.id) ||
        (capability.risk === 'execute' && request.principal === 'agent')
      ) {
        return {
          decision: 'require_approval',
          decisionId,
          approvalRequestId: createId('appr'),
        };
      }
      return {
        decision: 'allow',
        decisionId,
        grantId: createId('grant'),
        expiresAt: new Date(now().getTime() + 60_000).toISOString(),
      };
    },
  };
}

/**
 * Policy broker (blueprint §7): every tool invocation produces a recorded
 * PolicyDecision. Steps 2–9 detail (schema validation, sandbox execution,
 * result sanitization, audit emission) are layered by callers; the broker
 * owns the decision pipeline and the decision log.
 */
export function createPolicyBroker(options: BrokerOptions = {}) {
  const engine = options.engine ?? defaultEngine(options);
  const decisions: PolicyDecisionRecord[] = [];
  const now = options.now ?? (() => new Date());

  return {
    decide(request: PolicyRequest, capability: ToolCapability): BrokerResult {
      const decision = engine.decide(request, capability);
      const record: PolicyDecisionRecord = {
        request,
        decision,
        decidedAt: now().toISOString(),
      };
      decisions.push(record);
      return { decision, record };
    },
    decisions: () => [...decisions],
    /** The engine in use (exposed for inspection/testing). */
    engine,
  };
}

export type PolicyBroker = ReturnType<typeof createPolicyBroker>;
