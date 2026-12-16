import {
  createHash,
  createPublicKey,
  verify as cryptoVerify,
  type KeyObject,
} from 'node:crypto';
import {
  createId,
  ID_PREFIXES,
  MANIFEST_SCHEMA_VERSION,
  type VerificationManifest,
} from '@ai-toolkit/platform-contracts';
import { canonicalJson } from '@ai-toolkit/verification-service';
import {
  createGitWorktreeBackend,
  type WorkspaceBackend,
} from '@ai-toolkit/platform-sandbox';
import { createInMemoryReplayProtection } from './replay';
import type {
  GitProviderPort,
  PublishRejection,
  PublishRequest,
  PublishResult,
  Publisher,
  PublicationApproval,
  ReplayProtectionPort,
} from './types';

export interface PublisherOptions {
  provider: GitProviderPort;
  /** PEM public key matching the verification service's signing key. */
  verificationPublicKeyPem: string;
  /**
   * When set, manifest.signature.keyId must be one of these. Recommended in
   * production so key rotation is explicit rather than implicit.
   */
  trustedKeyIds?: string[];
  /**
   * Backend used to materialize a clean worktree at the pinned base SHA for
   * independent candidate recomputation. Defaults to git worktrees (dev);
   * use the container backend for untrusted publication paths.
   */
  workspaceBackend?: WorkspaceBackend;
  /**
   * Atomic replay protection for manifests and approvals. Defaults to an
   * in-memory implementation — single-process only. Production must supply
   * a durable implementation (unique constraints + reservation states).
   */
  replayProtection?: ReplayProtectionPort;
  /** Max manifest age before checks are considered expired. */
  manifestValidityMs?: number;
  /** Approval validity window when approval.expiresAt is absent. */
  approvalValidityMs?: number;
  now?: () => Date;
}

const DEFAULT_MANIFEST_VALIDITY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_APPROVAL_VALIDITY_MS = 60 * 60 * 1000;

function isManifest(v: unknown): v is VerificationManifest {
  const m = v as VerificationManifest;
  return (
    !!m &&
    m.schemaVersion === MANIFEST_SCHEMA_VERSION &&
    typeof m.taskId === 'string' &&
    !!m.repository &&
    !!m.candidate &&
    Array.isArray(m.checks) &&
    !!m.verification &&
    !!m.signature
  );
}

function verifySignature(
  manifest: VerificationManifest,
  publicKey: KeyObject,
): boolean {
  const { signature, ...rest } = manifest;
  try {
    return cryptoVerify(
      null,
      Buffer.from(canonicalJson(rest), 'utf8'),
      publicKey,
      Buffer.from(signature.value, 'base64'),
    );
  } catch {
    return false;
  }
}

function approvalState(
  approval: PublicationApproval | undefined,
  manifest: VerificationManifest,
  targetBranch: string,
  now: Date,
  validityMs: number,
  requireFullBinding: boolean,
): 'missing' | 'mismatch' | 'expired' | 'ok' {
  if (!approval) return 'missing';
  if (approval.candidateTreeSha !== manifest.repository.candidateTreeSha)
    return 'mismatch';
  // When approval is mandatory the approval must be fully bound to this
  // exact publication target — partially bound approvals are rejected.
  if (
    requireFullBinding &&
    (approval.repositoryId === undefined ||
      approval.baseSha === undefined ||
      approval.targetBranch === undefined ||
      approval.expiresAt === undefined ||
      approval.nonce === undefined)
  ) {
    return 'mismatch';
  }
  if (
    (approval.repositoryId !== undefined &&
      approval.repositoryId !== manifest.repository.repositoryId) ||
    (approval.baseSha !== undefined &&
      approval.baseSha !== manifest.repository.baseSha) ||
    (approval.targetBranch !== undefined &&
      approval.targetBranch !== targetBranch)
  ) {
    return 'mismatch';
  }
  const expires = approval.expiresAt
    ? new Date(approval.expiresAt).getTime()
    : new Date(approval.grantedAt).getTime() + validityMs;
  if (expires < now.getTime()) return 'expired';
  return 'ok';
}

/**
 * Publisher boundary (blueprint `07` §7): a separate least-privilege service
 * that re-validates everything independently before creating a draft PR.
 *
 * The candidate is treated as immutable: the publisher never inspects the
 * agent-owned workspace. It verifies the patch artifact against the signed
 * manifest's patchSha256, applies it to a clean worktree materialized at the
 * pinned base SHA, recomputes the candidate tree, and only then asks the git
 * provider to push — which re-verifies the staged tree hash and the remote
 * base before pushing without force.
 */
export function createPublisher(options: PublisherOptions): Publisher {
  const now = options.now ?? (() => new Date());
  const manifestValidityMs =
    options.manifestValidityMs ?? DEFAULT_MANIFEST_VALIDITY_MS;
  const approvalValidityMs =
    options.approvalValidityMs ?? DEFAULT_APPROVAL_VALIDITY_MS;
  const publicKey = createPublicKey(options.verificationPublicKeyPem);
  const workspaceBackend =
    options.workspaceBackend ?? createGitWorktreeBackend();
  const replayProtection =
    options.replayProtection ?? createInMemoryReplayProtection();

  return {
    async publish(request: PublishRequest): Promise<PublishResult> {
      const { task, manifest, repositoryPath, candidatePatch, approval } =
        request;
      const reject = (
        reason: PublishRejection,
        detail?: string,
      ): PublishResult => ({ ok: false, reason, detail });

      // 1. Schema.
      if (!isManifest(manifest)) {
        return reject('manifest_schema_invalid');
      }
      // 2. Signature — only the verification service's key is trusted.
      if (
        manifest.signature.algorithm !== 'ed25519' ||
        (options.trustedKeyIds !== undefined &&
          !options.trustedKeyIds.includes(manifest.signature.keyId)) ||
        !verifySignature(manifest, publicKey)
      ) {
        return reject('manifest_signature_invalid');
      }
      // 3. Freshness: checks must not be expired.
      const verifiedAt = new Date(manifest.verification.verifiedAt).getTime();
      if (
        Number.isNaN(verifiedAt) ||
        now().getTime() - verifiedAt > manifestValidityMs
      ) {
        return reject('manifest_expired');
      }
      // 5. Verification must have passed; publication is a separate grant.
      if (manifest.verification.status !== 'verified') {
        return reject('verification_not_passed', manifest.verification.status);
      }
      if (manifest.checks.some(c => c.status !== 'passed')) {
        return reject('verification_not_passed', 'not all checks passed');
      }
      // 6. Patch artifact must hash to the manifest's recorded digest.
      const patchSha256 = createHash('sha256')
        .update(candidatePatch, 'utf8')
        .digest('hex');
      if (patchSha256 !== manifest.candidate.patchSha256) {
        return reject(
          'candidate_mismatch',
          'candidate patch does not match manifest patchSha256',
        );
      }
      // 7. Independent recompute: apply the patch to a clean worktree at the
      //    pinned base SHA — never the agent-owned workspace.
      const verifyWs = await workspaceBackend.create({
        workspaceId: `publish-${manifest.manifestId}`,
        repositoryPath,
        baseSha: manifest.repository.baseSha,
      });
      let identity;
      try {
        await verifyWs.applyPatch(candidatePatch);
        identity = await verifyWs.candidateIdentity();
      } finally {
        await verifyWs.destroy().catch(() => undefined);
      }
      if (
        identity.baseSha !== manifest.repository.baseSha ||
        identity.treeSha !== manifest.repository.candidateTreeSha ||
        identity.patchSha256 !== manifest.candidate.patchSha256 ||
        JSON.stringify([...identity.changedPaths].sort()) !==
          JSON.stringify([...manifest.candidate.changedPaths].sort())
      ) {
        return reject(
          'candidate_mismatch',
          'recomputed candidate differs from manifest',
        );
      }
      // 8. Approval binding when the task policy requires it. A mandatory
      //    approval must be fully bound to this exact publication target.
      const targetBranch = manifest.publication.targetBranch;
      const requiresApproval =
        task.approvalPolicy?.publicationRequiresApproval ?? false;
      if (requiresApproval || approval) {
        const state = approvalState(
          approval,
          manifest,
          targetBranch,
          now(),
          approvalValidityMs,
          requiresApproval,
        );
        if (state === 'missing') return reject('approval_missing');
        if (state === 'mismatch') {
          return reject(
            'approval_mismatch',
            requiresApproval && approval
              ? 'approval is not fully bound to this publication target'
              : undefined,
          );
        }
        if (state === 'expired') return reject('approval_expired');
      }
      // 9. Atomic reservations: a manifest/approval can never authorize two
      //    publications, even across concurrent publisher processes.
      const publicationId = createId(ID_PREFIXES.publication);
      if (!(await replayProtection.reserveManifest(manifest.manifestId, publicationId))) {
        return reject('manifest_replay');
      }
      if (approval) {
        const reserved = await replayProtection.reserveApproval(
          approval.approvalId,
          publicationId,
        );
        if (!reserved) {
          await replayProtection.releaseReservation(publicationId);
          return reject('approval_replay');
        }
      }
      // 10. Draft PR only.
      const headBranch = `aitk/${task.taskId}`;
      try {
        const pr = await options.provider.createDraftPr({
          repositoryPath,
          headBranch,
          baseBranch: targetBranch,
          baseSha: manifest.repository.baseSha,
          expectedTreeSha: manifest.repository.candidateTreeSha,
          title: `aitk: ${task.objective.slice(0, 72)}`,
          body: [
            `Task: ${task.taskId}`,
            `Manifest: ${manifest.manifestId}`,
            `Candidate tree: ${manifest.repository.candidateTreeSha}`,
            '',
            'Auto-generated draft PR. Review and merge are manual.',
          ].join('\n'),
          patch: candidatePatch,
        });
        await replayProtection.completePublication(publicationId);
        return {
          ok: true,
          pr,
          auditEventId: createId(ID_PREFIXES.auditEvent),
        };
      } catch (err) {
        // Free the reservation so an interrupted publication can be retried.
        await replayProtection
          .releaseReservation(publicationId)
          .catch(() => undefined);
        return reject(
          'provider_error',
          err instanceof Error ? err.message : String(err),
        );
      }
    },
  };
}
