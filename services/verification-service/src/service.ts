import {
  createHash,
  generateKeyPairSync,
  sign as cryptoSign,
  type KeyObject,
} from 'node:crypto';
import {
  createId,
  ID_PREFIXES,
  MANIFEST_SCHEMA_VERSION,
  type TaskSpec,
  type VerificationCheck,
  type VerificationManifest,
} from '@ai-toolkit/platform-contracts';
import type { WorkspacePort } from '@ai-toolkit/platform-sandbox';

export interface CommandCheck {
  id: string;
  /** Shell command run inside the workspace; non-zero exit = failed. */
  command: string;
  tool?: string;
  toolVersion?: string;
  timeoutMs?: number;
}

export interface VerificationPolicy {
  policyVersion: string;
  checks: CommandCheck[];
}

export interface CandidateRef {
  patchSha256: string;
  treeSha: string;
  changedPaths: string[];
  artifactId: string;
}

export interface VerificationServiceOptions {
  verifierIdentity?: string;
  policy?: VerificationPolicy;
  /** ed25519 private key; generated ephemerally if omitted. */
  signingKey?: KeyObject;
  keyId?: string;
  now?: () => Date;
}

export interface VerificationService {
  verify(input: {
    task: TaskSpec;
    workspace: WorkspacePort;
    candidate: CandidateRef;
  }): Promise<VerificationManifest>;
  publicKeyPem(): string;
}

const DEFAULT_POLICY: VerificationPolicy = {
  policyVersion: 'verification-policy-1',
  checks: [],
};

/** Deterministic serialization shared with the publisher for signature checks. */
export function canonicalJson(value: unknown): string {
  // Deterministic serialization for signing: sort object keys recursively.
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value);
}

/**
 * Independent verification service (blueprint `07` §4–6): recomputes the
 * candidate identity from the workspace itself — never trusting values the
 * coding agent supplied — runs configured checks bound to that exact tree,
 * and emits an ed25519-signed evidence manifest.
 */
export function createVerificationService(
  options: VerificationServiceOptions = {},
): VerificationService {
  const now = options.now ?? (() => new Date());
  const policy = options.policy ?? DEFAULT_POLICY;
  const identity = options.verifierIdentity ?? 'verification-service';
  const { privateKey, publicKey } = options.signingKey
    ? { privateKey: options.signingKey, publicKey: options.signingKey }
    : generateKeyPairSync('ed25519');
  const keyId =
    options.keyId ??
    `verifier-key-${createHash('sha256')
      .update(publicKey.export({ type: 'spki', format: 'pem' }) as string)
      .digest('hex')
      .slice(0, 16)}`;

  async function verify({
    task,
    workspace,
    candidate,
  }: Parameters<
    VerificationService['verify']
  >[0]): Promise<VerificationManifest> {
    const checks: VerificationCheck[] = [];

    // 1. Candidate integrity: independently recompute identity.
    const recomputed = await workspace.candidateIdentity();
    const integrityProblems: string[] = [];
    if (recomputed.patchSha256 !== candidate.patchSha256)
      integrityProblems.push('patchSha256 mismatch');
    if (recomputed.treeSha !== candidate.treeSha)
      integrityProblems.push('treeSha mismatch');
    const claimed = [...candidate.changedPaths].sort();
    if (JSON.stringify(claimed) !== JSON.stringify(recomputed.changedPaths)) {
      integrityProblems.push('changedPaths mismatch');
    }
    checks.push({
      id: 'candidate-integrity',
      status: integrityProblems.length ? 'failed' : 'passed',
      tool: 'workspace.candidateIdentity',
      toolVersion: '1.0',
      exitCode: integrityProblems.length ? 1 : 0,
    });

    // 2. Allowed/forbidden path policy.
    const constraints = task.constraints ?? {};
    const pathViolations = recomputed.changedPaths.filter(p => {
      if (
        constraints.forbiddenPaths?.some(
          f => p === f || p.startsWith(f.replace(/\/$/, '') + '/'),
        )
      )
        return true;
      if (
        constraints.allowedPaths?.length &&
        !constraints.allowedPaths.some(
          a => p === a || p.startsWith(a.replace(/\/$/, '') + '/'),
        )
      )
        return true;
      return false;
    });
    checks.push({
      id: 'allowed-paths',
      status: pathViolations.length ? 'failed' : 'passed',
      tool: 'policy.path-scope',
      toolVersion: '1.0',
      exitCode: pathViolations.length ? 1 : 0,
    });

    // 3. Configured command checks, bound to this exact tree.
    for (const check of policy.checks) {
      const started = Date.now();
      const res = await workspace.exec(check.command, {
        timeoutMs: check.timeoutMs,
      });
      checks.push({
        id: check.id,
        status: res.timedOut
          ? 'error'
          : res.exitCode === 0
            ? 'passed'
            : 'failed',
        tool: check.tool ?? 'shell',
        toolVersion: check.toolVersion ?? '1.0',
        exitCode: res.exitCode,
        durationMs: Date.now() - started,
      });
    }

    const allPassed = checks.every(c => c.status === 'passed');
    const manifestBase = {
      schemaVersion: MANIFEST_SCHEMA_VERSION,
      manifestId: createId(ID_PREFIXES.verification),
      taskId: task.taskId,
      repository: {
        provider: task.repository.provider,
        repositoryId: task.repository.repositoryId,
        baseSha: task.repository.baseSha,
        candidateCommitSha: recomputed.treeSha, // tree sha stands in until a commit is created
        candidateTreeSha: recomputed.treeSha,
      },
      candidate: {
        patchSha256: recomputed.patchSha256,
        changedPaths: recomputed.changedPaths,
        artifactId: candidate.artifactId,
      },
      checks,
      verification: {
        status: (allPassed ? 'verified' : 'failed') as
          | 'verified'
          | 'failed'
          | 'inconclusive',
        verifiedAt: now().toISOString(),
        verifierIdentity: identity,
        policyVersion: policy.policyVersion,
      },
      publication: {
        authorized: false,
        targetBranch: task.repository.targetBranch ?? 'main',
        action: 'create_draft_pull_request' as const,
      },
    };

    const signatureValue = cryptoSign(
      null,
      Buffer.from(canonicalJson(manifestBase), 'utf8'),
      privateKey,
    ).toString('base64');

    return {
      ...manifestBase,
      signature: { algorithm: 'ed25519', keyId, value: signatureValue },
    };
  }

  return {
    verify,
    publicKeyPem: () =>
      publicKey.export({ type: 'spki', format: 'pem' }).toString(),
  };
}
