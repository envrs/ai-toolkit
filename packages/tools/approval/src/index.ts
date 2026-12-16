import type {
  ToolApprovalDecision,
  ToolApprovalGate,
  ToolApprovalRequest,
} from '@ai-toolkit/tools';

/**
 * Human-in-the-loop approval gate for tool execution.
 *
 * `request()` parks the call until a reviewer resolves it with `approve()` or
 * `reject()`, or until the caller's abort signal fires. Nothing is approved by
 * default: unresolved requests never execute.
 */

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export type ApprovalRecord = {
  readonly id: string;
  readonly toolName: string;
  readonly args: Record<string, unknown>;
  readonly reason?: string;
  readonly requestedBy?: string;
  readonly createdAt: number;
  readonly status: ApprovalStatus;
  readonly decisionReason?: string;
  readonly decidedBy?: string;
};

export interface ApprovalGate extends ToolApprovalGate {
  request(request: ToolApprovalRequest): Promise<ToolApprovalDecision>;
  /** Resolve a pending request as approved. Returns false if not pending. */
  approve(requestId: string, approver?: string): boolean;
  /** Resolve a pending request as rejected. Returns false if not pending. */
  reject(requestId: string, reason?: string, approver?: string): boolean;
  get(requestId: string): ApprovalRecord | undefined;
  pending(): readonly ApprovalRecord[];
  readonly pendingCount: number;
}

type InternalRecord = {
  record: ApprovalRecord;
  settle: (decision: ToolApprovalDecision) => void;
  cleanup: () => void;
};

export function createApprovalGate(): ApprovalGate {
  const records = new Map<string, InternalRecord>();
  let counter = 0;

  function decide(
    requestId: string,
    status: Exclude<ApprovalStatus, 'pending'>,
    decision: ToolApprovalDecision,
    approver?: string,
  ): boolean {
    const entry = records.get(requestId);
    if (!entry || entry.record.status !== 'pending') {
      return false;
    }

    entry.cleanup();
    entry.record = {
      ...entry.record,
      status,
      decisionReason: decision.reason,
      decidedBy: approver,
    };
    entry.settle(decision);
    return true;
  }

  return {
    request({ toolName, args, reason, requestedBy, abortSignal }) {
      const id = `apr_${++counter}`;

      if (abortSignal?.aborted) {
        return Promise.resolve({
          approved: false,
          reason: 'Approval request aborted before review.',
        });
      }

      return new Promise<ToolApprovalDecision>(resolve => {
        const onAbort = () => {
          decide(id, 'rejected', {
            approved: false,
            reason: 'Approval request aborted.',
          });
        };

        const settle = (decision: ToolApprovalDecision) => {
          records.delete(id);
          resolve(decision);
        };

        const cleanup = () => {
          abortSignal?.removeEventListener('abort', onAbort);
        };

        records.set(id, {
          record: {
            id,
            toolName,
            args,
            reason,
            requestedBy,
            createdAt: Date.now(),
            status: 'pending',
          },
          settle,
          cleanup,
        });

        abortSignal?.addEventListener('abort', onAbort, { once: true });
      });
    },

    approve(requestId, approver) {
      return decide(requestId, 'approved', { approved: true }, approver);
    },

    reject(requestId, reason, approver) {
      return decide(
        requestId,
        'rejected',
        {
          approved: false,
          reason: reason ?? 'Rejected by reviewer.',
        },
        approver,
      );
    },

    get: requestId => records.get(requestId)?.record,

    pending: () =>
      [...records.values()]
        .map(entry => entry.record)
        .filter(record => record.status === 'pending'),

    get pendingCount() {
      return records.size;
    },
  };
}
