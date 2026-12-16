import type {
  TaskSpec,
  VerificationManifest,
} from '@ai-toolkit/platform-contracts';

export const PUBLISHER_SCHEMA_VERSION = '1.0' as const;

/**
 * Human/system approval bound to an exact candidate (blueprint `07` §7.6).
 * `candidateTreeSha` is required; the repository/base/branch fields bind the
 * approval to a specific publication target. When
 * `task.approvalPolicy.publicationRequiresApproval` is true the publisher
 * requires the approval to be *fully bound*: repositoryId, baseSha,
 * targetBranch, an expiry and a nonce must all be present and match the
 * manifest — a partially bound approval is rejected. Approval ids are
 * single-use — a consumed approval cannot authorize a second publication.
 */
export interface PublicationApproval {
  approvalId: string;
  grantedBy: string;
  grantedAt: string;
  expiresAt?: string;
  /** Must equal manifest.repository.candidateTreeSha. */
  candidateTreeSha: string;
  /** When set, must equal manifest.repository.repositoryId. Required for
   *  publication when approval is mandatory. */
  repositoryId?: string;
  /** When set, must equal manifest.repository.baseSha. Required for
   *  publication when approval is mandatory. */
  baseSha?: string;
  /** When set, must equal manifest.publication.targetBranch. Required for
   *  publication when approval is mandatory. */
  targetBranch?: string;
  /** Single-use nonce; required for publication when approval is mandatory. */
  nonce?: string;
  scope?: string[];
}

/**
 * Atomic replay protection for publications. Implementations must make
 * `reserve*` atomic across processes (e.g. a unique constraint in Postgres):
 * a reservation succeeds at most once per id, `completePublication` marks the
 * reservation permanent, and `releaseReservation` frees it so an interrupted
 * publication can be retried safely.
 */
export interface ReplayProtectionPort {
  /** Reserve a manifest for publication; false if already reserved/completed. */
  reserveManifest(manifestId: string, publicationId: string): Promise<boolean>;
  /** Reserve an approval for publication; false if already consumed. */
  reserveApproval(approvalId: string, publicationId: string): Promise<boolean>;
  /** Mark a publication finished; its reservations become permanent. */
  completePublication(publicationId: string): Promise<void>;
  /** Release a reservation after a failed publication attempt. */
  releaseReservation(publicationId: string): Promise<void>;
}

export interface PublishRequest {
  task: TaskSpec;
  manifest: VerificationManifest;
  /**
   * Local repository checkout/clone used to materialize a clean verification
   * worktree and to push the candidate branch. The publisher never reads the
   * agent-owned workspace — the candidate is the immutable patch artifact.
   */
  repositoryPath: string;
  /**
   * Canonical candidate diff captured when the manifest was issued. Its
   * sha256 must equal manifest.candidate.patchSha256; the publisher applies
   * it to a fresh worktree at the pinned base SHA and recomputes the tree.
   */
  candidatePatch: string;
  /** Required when task.approvalPolicy.publicationRequiresApproval. */
  approval?: PublicationApproval;
}

export interface DraftPr {
  prId: string;
  url?: string;
  number?: number;
  headBranch: string;
  baseBranch: string;
  title: string;
  draft: true;
  createdAt: string;
}

export type PublishRejection =
  | 'manifest_schema_invalid'
  | 'manifest_signature_invalid'
  | 'manifest_replay'
  | 'manifest_expired'
  | 'verification_not_passed'
  | 'candidate_mismatch'
  | 'base_changed'
  | 'approval_missing'
  | 'approval_mismatch'
  | 'approval_replay'
  | 'approval_expired'
  | 'provider_error';

export type PublishResult =
  | { ok: true; pr: DraftPr; auditEventId: string }
  | { ok: false; reason: PublishRejection; detail?: string };

/**
 * Git provider port — the publisher talks to this, never to agent code.
 * `LocalGitProvider` implements it against a local checkout + bare remote
 * (dev/test only — it does not create a real remote PR); a GitHub App
 * adapter implements the same port in production.
 */
export interface GitProviderPort {
  /** Push the candidate as a new branch and open a draft PR. */
  createDraftPr(input: {
    repositoryPath: string;
    headBranch: string;
    baseBranch: string;
    /** Pinned base commit; provider must not substitute a moved branch head. */
    baseSha: string;
    /** When set, provider must verify the staged tree hash before committing. */
    expectedTreeSha?: string;
    title: string;
    body: string;
    /** Unified diff to apply on top of baseSha. */
    patch: string;
  }): Promise<DraftPr>;
}

export interface Publisher {
  publish(request: PublishRequest): Promise<PublishResult>;
}
