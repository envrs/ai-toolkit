import type { TaskStatus } from './task-status';

export interface AcceptanceCriterion {
  id: string;
  description: string;
  verification:
    | 'integration_test'
    | 'regression_test'
    | 'unit_test'
    | 'manual'
    | string;
}

export interface RepositoryRef {
  repositoryId: string;
  provider: string;
  owner: string;
  name: string;
  baseSha: string;
  targetBranch?: string;
}

export interface TaskConstraints {
  allowedPaths?: string[];
  forbiddenPaths?: string[];
  maxCostMicros?: number;
  deadlineSeconds?: number;
  maxParallelSteps?: number;
  networkPolicy?: 'deny_by_default' | 'allowlist' | 'unrestricted';
}

export interface ApprovalPolicy {
  mode: 'manual' | 'auto' | 'never';
  publicationRequiresApproval: boolean;
}

/** Client-submitted task intent (POST /v1/tasks). Server assigns taskId. */
export interface SubmitTaskRequest {
  schemaVersion: string;
  projectId: string;
  repository: RepositoryRef;
  objective: string;
  acceptanceCriteria: AcceptanceCriterion[];
  constraints?: TaskConstraints;
  requiredCapabilities?: string[];
  approvalPolicy?: ApprovalPolicy;
}

/** Persisted task specification, bound to a server-assigned task id. */
export interface TaskSpec extends SubmitTaskRequest {
  taskId: string;
  status: TaskStatus;
  /** Optimistic-concurrency version; incremented on every transition. */
  version: number;
  createdAt: string;
  updatedAt: string;
}
