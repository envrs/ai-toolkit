import type {
  ToolPermissionChecker,
  ToolPermissionDecision,
} from '@ai-toolkit/tools';

/**
 * Tool permission policy.
 *
 * Rules match a tool by exact name, regular expression, or a predicate over
 * the call arguments. Evaluation is fail-closed: a matching `deny` rule always
 * wins over `allow`, and unmatched calls fall back to `defaultEffect`
 * (`'deny'` when an allowlist is supplied, otherwise `'allow'`).
 */

export type ToolPermissionRule =
  | string
  | RegExp
  | {
      readonly tool: string | RegExp;
      /** Optional predicate over the call arguments. */
      readonly when?: (args: Record<string, unknown>) => boolean;
    };

export type ToolPermissionPolicyOptions = {
  readonly allow?: readonly ToolPermissionRule[];
  readonly deny?: readonly ToolPermissionRule[];
  /**
   * Decision when no rule matches.
   *
   * @default 'deny' when `allow` is provided, 'allow' otherwise
   */
  readonly defaultEffect?: 'allow' | 'deny';
};

export interface ToolPermissionPolicy extends ToolPermissionChecker {
  readonly defaultEffect: 'allow' | 'deny';
  check(
    toolName: string,
    args: Record<string, unknown>,
  ): ToolPermissionDecision;
}

function matchesName(rule: string | RegExp, toolName: string): boolean {
  return typeof rule === 'string' ? rule === toolName : rule.test(toolName);
}

function matchesRule(
  rule: ToolPermissionRule,
  toolName: string,
  args: Record<string, unknown>,
): boolean {
  if (typeof rule === 'string' || rule instanceof RegExp) {
    return matchesName(rule, toolName);
  }
  if (!matchesName(rule.tool, toolName)) {
    return false;
  }
  return rule.when ? rule.when(args) : true;
}

export function createToolPermissionPolicy(
  options: ToolPermissionPolicyOptions = {},
): ToolPermissionPolicy {
  const allow = options.allow ?? [];
  const deny = options.deny ?? [];
  const defaultEffect =
    options.defaultEffect ?? (options.allow ? 'deny' : 'allow');

  return {
    defaultEffect,

    check(toolName, args) {
      if (deny.some(rule => matchesRule(rule, toolName, args))) {
        return {
          allowed: false,
          reason: `Tool "${toolName}" is denied by policy.`,
        };
      }

      if (allow.some(rule => matchesRule(rule, toolName, args))) {
        return { allowed: true };
      }

      if (defaultEffect === 'allow') {
        return { allowed: true };
      }

      return {
        allowed: false,
        reason: `Tool "${toolName}" is not on the allowlist.`,
      };
    },
  };
}
