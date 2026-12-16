import type { ReplayProtectionPort } from './types';

interface Reservation {
  manifestId: string;
  approvalId?: string;
  completed: boolean;
}

/**
 * In-memory ReplayProtectionPort — correct single-process semantics
 * (atomic reserve, release on failure, permanent on completion) but NOT
 * safe across processes or restarts. Production must back this port with a
 * database unique constraint + reservation state machine (Phase 5).
 */
export function createInMemoryReplayProtection(): ReplayProtectionPort {
  const manifests = new Map<string, string>(); // manifestId -> publicationId
  const approvals = new Map<string, string>(); // approvalId -> publicationId
  const publications = new Map<string, Reservation>();

  return {
    async reserveManifest(manifestId, publicationId) {
      if (manifests.has(manifestId)) return false;
      manifests.set(manifestId, publicationId);
      publications.set(publicationId, { manifestId, completed: false });
      return true;
    },
    async reserveApproval(approvalId, publicationId) {
      if (approvals.has(approvalId)) return false;
      approvals.set(approvalId, publicationId);
      const pub = publications.get(publicationId);
      if (pub) pub.approvalId = approvalId;
      return true;
    },
    async completePublication(publicationId) {
      const pub = publications.get(publicationId);
      if (pub) pub.completed = true;
    },
    async releaseReservation(publicationId) {
      const pub = publications.get(publicationId);
      if (!pub) return;
      manifests.delete(pub.manifestId);
      if (pub.approvalId) approvals.delete(pub.approvalId);
      publications.delete(publicationId);
    },
  };
}
