import { AITOOLKITError } from '@ai-toolkit/provider';

export type Policy = {
  readonly id: string;
  readonly rules: readonly string[];
  readonly effect: 'allow' | 'deny';
};

export interface PolicyEngine {
  evaluate(policy: Policy, action: string): boolean;
  addPolicy(policy: Policy): void;
  removePolicy(policyId: string): void;
  getPolicy(policyId: string): Policy | undefined;
  listPolicies(): readonly Policy[];
}

export interface PolicyEngineRuntime {
  registerEngine(name: string, engine: PolicyEngine): void;
  getEngine(name: string): PolicyEngine | undefined;
  evaluate(policy: Policy, action: string): boolean;
}

function matchesRule(rule: string, action: string): boolean {
  if (rule === '*') return true;
  if (rule === action) return true;
  if (!rule.includes('*')) return false;
  const escaped = rule
    .split('*')
    .map(part => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${escaped}$`).test(action);
}

export function createPolicyEngine(): PolicyEngine {
  const policies = new Map<string, Policy>();

  return {
    evaluate(policy, action) {
      const matches = policy.rules.some(rule => matchesRule(rule, action));
      // An allow policy permits matched actions; a deny policy blocks matched
      // actions and permits everything else.
      return policy.effect === 'allow' ? matches : !matches;
    },

    addPolicy(policy) {
      if (!policy.id) {
        throw new AITOOLKITError({
          name: 'AI_PolicyError',
          message: 'Policy id must be non-empty.',
        });
      }
      policies.set(policy.id, { ...policy, rules: [...policy.rules] });
    },

    removePolicy: policyId => {
      policies.delete(policyId);
    },

    getPolicy: policyId => policies.get(policyId),

    listPolicies: () => [...policies.values()],
  };
}

export function createPolicyEngineRuntime(
  defaultEngine: PolicyEngine = createPolicyEngine(),
): PolicyEngineRuntime {
  const engines = new Map<string, PolicyEngine>([['default', defaultEngine]]);

  return {
    registerEngine(name, engine) {
      if (!name) {
        throw new AITOOLKITError({
          name: 'AI_PolicyError',
          message: 'Policy engine name must be non-empty.',
        });
      }
      engines.set(name, engine);
    },
    getEngine: name => engines.get(name),
    evaluate(policy, action) {
      return defaultEngine.evaluate(policy, action);
    },
  };
}
