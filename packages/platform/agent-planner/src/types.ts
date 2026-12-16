import type { AgentAssignment } from '@ai-toolkit/platform-contracts';

export const PLAN_SCHEMA_VERSION = '1.0' as const;

export type PlanStepKind =
  | 'inspect'
  | 'implement'
  | 'test'
  | 'verify'
  | 'review'
  | 'report';

/** Agent roles from blueprint `03` §4 — one shared runtime, role config. */
export type AgentRole =
  | 'repository-analyst'
  | 'architect-planner'
  | 'implementer'
  | 'test-engineer'
  | 'security-reviewer'
  | 'independent-reviewer'
  | 'documentation-agent'
  | 'orchestrator';

export interface PlanStep {
  /** Stable step id within the plan, e.g. 'step_1'. */
  stepId: string;
  kind: PlanStepKind;
  /** Agent role executing this step (blueprint `03` §4). */
  role: AgentRole;
  title: string;
  /** Free-text instructions handed to the agent as its input objective. */
  instructions: string;
  /** Capability ids the step's agent may invoke. */
  allowedCapabilities: string[];
  /** Step ids that must complete before this step can start. */
  dependsOn: string[];
  /**
   * When false, this step must not run concurrently with siblings at the
   * same dependency depth (default true only for read-only roles).
   */
  parallelSafe?: boolean;
  /** Optional per-step budget overrides. */
  budget?: Partial<AgentAssignment<unknown>['budget']>;
}

export interface PlanGraph {
  schemaVersion: string;
  planId: string;
  taskId: string;
  /** Base commit the plan was produced against. */
  baseSha: string;
  steps: PlanStep[];
  createdAt: string;
}

export class PlanValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PlanValidationError';
  }
}
