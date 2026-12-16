export const MANIFEST_SCHEMA_VERSION = '1.0' as const;

export type CheckStatus = 'passed' | 'failed' | 'skipped' | 'error';

export interface VerificationCheck {
  id: string;
  status: CheckStatus;
  tool: string;
  toolVersion: string;
  artifactId?: string;
  /** A skipped check is not a pass. */
  exitCode?: number;
  durationMs?: number;
}

export interface VerificationSignature {
  algorithm: 'ed25519';
  keyId: string;
  value: string;
}

export interface VerificationManifest {
  schemaVersion: string;
  manifestId: string;
  taskId: string;
  repository: {
    provider: string;
    repositoryId: string;
    baseSha: string;
    candidateCommitSha: string;
    candidateTreeSha: string;
  };
  candidate: {
    patchSha256: string;
    changedPaths: string[];
    artifactId: string;
  };
  checks: VerificationCheck[];
  verification: {
    status: 'verified' | 'failed' | 'inconclusive';
    verifiedAt: string;
    verifierIdentity: string;
    policyVersion: string;
  };
  signature: VerificationSignature;
  publication: {
    authorized: boolean;
    targetBranch: string;
    action: 'create_draft_pull_request';
  };
}
