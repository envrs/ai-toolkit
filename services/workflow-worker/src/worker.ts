import {
  createId,
  ID_PREFIXES,
  type AgentOutcome,
  type TaskSpec,
} from '@ai-toolkit/platform-contracts';
import {
  createHeuristicPlanner,
  type PlanGraph,
  type PlanStep,
  topoSort,
} from '@ai-toolkit/platform-agent-planner';
import {
  createAgentRuntime,
  type AgentRuntime,
  type RoutedAssignment,
} from '@ai-toolkit/platform-agent-runtime';
import {
  createModelRouter,
  type ModelRouter,
} from '@ai-toolkit/platform-model-router';
import type { ModelPort } from '@ai-toolkit/platform-model-adapters';
import {
  createPolicyBroker,
  createToolRegistry,
  type ToolRegistry,
} from '@ai-toolkit/platform-tool-registry';
import {
  createGitWorktreeBackend,
  type WorkspaceBackend,
  type WorkspacePort,
} from '@ai-toolkit/platform-sandbox';
import { createWorkspaceTools } from '@ai-toolkit/platform-workspace-tools';
import type { ControlPlane } from '@ai-toolkit/control-plane';
import type { VerificationService } from '@ai-toolkit/verification-service';
import type {
  WorkflowDefinitionImpl,
  WorkflowEngine,
} from '@ai-toolkit/platform-workflow';

export interface WorkerLease {
  leaseId: string;
  fencingToken: number;
  taskId: string;
  expiresAt: string;
}

export interface LeaseManager {
  acquire(taskId: string, ttlMs?: number): WorkerLease;
  heartbeat(lease: WorkerLease, ttlMs?: number): WorkerLease;
  /** Throws if the lease is stale (fencing token superseded or expired). */
  assertCurrent(lease: WorkerLease): void;
  release(lease: WorkerLease): void;
}

/** In-memory lease manager with monotonically increasing fencing tokens. */
export function createLeaseManager(
  now: () => Date = () => new Date(),
): LeaseManager {
  const leases = new Map<string, WorkerLease & { fencingToken: number }>();
  const tokens = new Map<string, number>();
  return {
    acquire(taskId, ttlMs = 60_000) {
      const fencingToken = (tokens.get(taskId) ?? 0) + 1;
      tokens.set(taskId, fencingToken);
      const lease: WorkerLease = {
        leaseId: createId('lease'),
        fencingToken,
        taskId,
        expiresAt: new Date(now().getTime() + ttlMs).toISOString(),
      };
      leases.set(taskId, lease);
      return lease;
    },
    heartbeat(lease, ttlMs = 60_000) {
      const current = leases.get(lease.taskId);
      if (!current || current.fencingToken !== lease.fencingToken) {
        throw new Error(`stale lease for task ${lease.taskId}`);
      }
      current.expiresAt = new Date(now().getTime() + ttlMs).toISOString();
      return { ...current };
    },
    assertCurrent(lease) {
      const current = leases.get(lease.taskId);
      if (!current || current.fencingToken !== lease.fencingToken) {
        throw new Error(`stale fencing token for task ${lease.taskId}`);
      }
      if (new Date(current.expiresAt).getTime() < now().getTime()) {
        throw new Error(`lease expired for task ${lease.taskId}`);
      }
    },
    release(lease) {
      const current = leases.get(lease.taskId);
      if (current && current.fencingToken === lease.fencingToken) {
        leases.delete(lease.taskId);
      }
    },
  };
}

export interface WorkerDeps {
  controlPlane: ControlPlane;
  engine: WorkflowEngine;
  /** Model ports keyed by modelRef; router picks among registered descriptors. */
  models: Record<string, ModelPort>;
  router?: ModelRouter;
  tools?: ToolRegistry;
  agentRuntime?: AgentRuntime;
  planner?: ReturnType<typeof createHeuristicPlanner>;
  /** Workspace backend; defaults to local git worktrees (dev). Use the
   *  container backend for untrusted execution (decision D3). */
  workspaceBackend?: WorkspaceBackend;
  /** Local filesystem path to the task's repository checkout. */
  repositoryPathFor?: (task: TaskSpec) => string | undefined;
  /** Independent verification service; required to reach 'verified'. */
  verification?: VerificationService;
  leases?: LeaseManager;
  workspaceTools?: boolean;
  /** Max automated repair cycles after a `needs_changes` verdict (default 2,
   *  i.e. two repairs plus the initial execution). */
  maxRepairCycles?: number;
  /** Consecutive repair cycles allowed to produce an identical candidate
   *  tree before the task fails as no-progress (default 1). */
  maxNoProgressRepairs?: number;
  now?: () => Date;
}

export interface TaskRunResult {
  taskId: string;
  status: string;
  planId?: string;
  agentOutcomes: Array<{ stepId: string; outcome: AgentOutcome<unknown> }>;
  artifactIds: string[];
  manifestId?: string;
  verificationStatus?: string;
}

/**
 * Task execution worker (Phase 2+3 slice): lease → plan → per-step agent
 * runs inside an isolated workspace → candidate identity → independent
 * verification → verified/needs_changes/failed. Publication is Phase 4.
 */
export function createWorkflowWorker(deps: WorkerDeps) {
  const now = deps.now ?? (() => new Date());
  const router = deps.router ?? createModelRouter();
  const tools = deps.tools ?? createToolRegistry();
  const planner = deps.planner ?? createHeuristicPlanner();
  const leases = deps.leases ?? createLeaseManager(now);
  const workspaceBackend = deps.workspaceBackend ?? createGitWorktreeBackend();

  function modelFor(task: TaskSpec): { model: ModelPort; modelRef: string } {
    const decision = router.route({ requiredCapabilities: ['text', 'tools'] });
    const model = deps.models[decision.modelRef];
    if (!model)
      throw new Error(`no ModelPort registered for ${decision.modelRef}`);
    return { model, modelRef: decision.modelRef };
  }

  function makeRuntime(
    model: ModelPort,
    workspaceRoot: string,
    registry: ToolRegistry,
  ): AgentRuntime {
    if (deps.agentRuntime) return deps.agentRuntime;
    const broker = createPolicyBroker({ workspaceRoot });
    return createAgentRuntime({
      model,
      resolveTool: id => registry.get(id),
      broker,
      buildPrompt: assignment => [
        {
          role: 'system',
          content: `You are agent "${assignment.role}" working on task ${assignment.taskId}, step ${assignment.stepId}. Complete the instructions using only the allowed capabilities. Workspace root: ${workspaceRoot}`,
        },
        { role: 'user', content: JSON.stringify(assignment.input) },
      ],
    });
  }

  async function runTask(
    taskId: string,
    signal: AbortSignal,
  ): Promise<TaskRunResult> {
    const stored = await deps.controlPlane.getTask(taskId);
    if (!stored) throw new Error(`task ${taskId} not found`);
    const task = stored.task;
    const result: TaskRunResult = {
      taskId,
      status: 'running',
      agentOutcomes: [],
      artifactIds: [],
    };

    const transition = async (
      to: Parameters<ControlPlane['transition']>[1],
      payload?: Record<string, unknown>,
    ) => {
      await deps.controlPlane.transition(taskId, to, payload);
    };

    const lease = leases.acquire(taskId);
    const heartbeat = setInterval(() => {
      try {
        leases.heartbeat(lease);
      } catch {
        // lease lost; the fencing check at result-application time will catch it
      }
    }, 15_000);
    heartbeat.unref?.();

    let workspace: WorkspacePort | undefined;
    try {
      leases.assertCurrent(lease);
      await transition('validating', {
        by: 'workflow-worker',
        leaseId: lease.leaseId,
      });
      await transition('queued');
      await transition('planning');

      // Materialize the isolated workspace at the pinned base SHA.
      const repoPath = deps.repositoryPathFor?.(task);
      if (repoPath) {
        workspace = await workspaceBackend.create({
          workspaceId: task.taskId,
          repositoryPath: repoPath,
          baseSha: task.repository.baseSha,
        });
      }

      const { model, modelRef } = modelFor(task);
      const registry = createToolRegistry();
      for (const t of tools.list()) {
        const full = tools.get(t.id);
        if (full) registry.register(full);
      }
      if (workspace && deps.workspaceTools !== false) {
        for (const t of createWorkspaceTools(workspace)) registry.register(t);
      }
      const workspaceRoot = workspace?.root ?? '.';
      const runtime = makeRuntime(model, workspaceRoot, registry);

      /** Overall task deadline from constraints.deadlineSeconds (if set). */
      const taskDeadlineMs = task.constraints?.deadlineSeconds
        ? new Date(task.createdAt).getTime() +
          task.constraints.deadlineSeconds * 1000
        : undefined;
      const taskDeadlineExceeded = () =>
        taskDeadlineMs !== undefined && now().getTime() > taskDeadlineMs;

      /** Runs one agent assignment for a plan step. */
      const runStep = async (
        step: PlanStep,
        ctx: { signal: AbortSignal },
      ): Promise<void> => {
        leases.assertCurrent(lease);
        if (taskDeadlineExceeded()) {
          throw new Error('task deadline exceeded');
        }
        const stepDeadline = new Date(now().getTime() + 120_000);
        const deadline = new Date(
          taskDeadlineMs !== undefined
            ? Math.min(stepDeadline.getTime(), taskDeadlineMs)
            : stepDeadline.getTime(),
        ).toISOString();
        const assignment: RoutedAssignment<unknown> = {
          taskId: task.taskId,
          taskRunId: createId('run'),
          stepId: step.stepId,
          agentRunId: createId('agent'),
          role: step.role,
          assignmentVersion: 1,
          input: {
            objective: step.instructions,
            planStep: step.stepId,
            role: step.role,
            lease: { leaseId: lease.leaseId, fencingToken: lease.fencingToken },
          },
          repository: workspace
            ? {
                repositoryId: task.repository.repositoryId,
                baseSha: task.repository.baseSha,
                treeSha: '',
                snapshotUri: workspace.root,
              }
            : undefined,
          allowedCapabilities: step.allowedCapabilities,
          budget: {
            deadlineAt: deadline,
            maxModelCalls: 10,
            maxToolCalls: 20,
            maxTokens: 200_000,
            maxCostMicros: task.constraints?.maxCostMicros,
          },
          contextArtifactIds: [],
          modelRef,
        };
        const outcome = await runtime.run(assignment, ctx.signal);
        result.agentOutcomes.push({ stepId: step.stepId, outcome });
        if (outcome.status === 'cancelled') throw new Error('cancelled');
        if (outcome.status === 'failed' || outcome.status === 'blocked') {
          throw new Error(
            `step ${step.stepId} (${step.role}) ${outcome.status}: ${'reason' in outcome ? outcome.reason : outcome.code}`,
          );
        }
      };

      /** Groups plan steps into dependency-depth levels for the engine. */
      const levelsOf = (plan: PlanGraph): PlanStep[][] => {
        const byId = new Map(plan.steps.map(s => [s.stepId, s]));
        const depth = new Map<string, number>();
        const depthOf = (id: string): number => {
          const cached = depth.get(id);
          if (cached !== undefined) return cached;
          const step = byId.get(id)!;
          const d = step.dependsOn.length
            ? 1 + Math.max(...step.dependsOn.map(depthOf))
            : 0;
          depth.set(id, d);
          return d;
        };
        for (const s of plan.steps) depthOf(s.stepId);
        const maxDepth = Math.max(...depth.values());
        const levels: PlanStep[][] = Array.from(
          { length: maxDepth + 1 },
          () => [],
        );
        // topo order within each level
        for (const s of topoSort(plan)) levels[depth.get(s.stepId)!].push(s);
        return levels;
      };

      /** Executes a plan through the workflow engine; resolves to a verdict. */
      const executePlan = async (
        plan: PlanGraph,
      ): Promise<{
        verdict: 'completed' | 'failed' | 'cancelled';
        error?: string;
      }> => {
        const levels = levelsOf(plan);
        const def: WorkflowDefinitionImpl<PlanGraph, PlanGraph> = {
          workflowId: 'task_execution_v1',
          steps: levels.map((levelSteps, i) => ({
            stepId: `level_${i}`,
            run: async (planGraph, ctx) => {
              // Read-only (parallelSafe) steps may run concurrently; anything
              // else runs serially to avoid shared-workspace conflicts.
              const unsafe = levelSteps.filter(s => s.parallelSafe !== true);
              const safe = levelSteps.filter(s => s.parallelSafe === true);
              for (const s of unsafe) await runStep(s, ctx);
              await Promise.all(safe.map(s => runStep(s, ctx)));
              return planGraph;
            },
          })),
        };
        const wfRun = await deps.engine.start(def, plan);
        let final = deps.engine.get(wfRun.runId);
        for (
          let i = 0;
          i < 600 &&
          final &&
          !['completed', 'failed', 'cancelled'].includes(final.status);
          i++
        ) {
          await new Promise(r => setTimeout(r, 50));
          final = deps.engine.get(wfRun.runId);
        }
        if (signal.aborted) {
          await deps.engine.cancel(wfRun.runId);
          return { verdict: 'cancelled' };
        }
        return final?.status === 'completed'
          ? { verdict: 'completed' }
          : {
              verdict: 'failed',
              error: final?.error?.message ?? 'plan execution failed',
            };
      };

      /** Independent verification of the current workspace candidate.
       *  `integrity_failure` is a trust violation — terminal, never repaired.
       *  `needs_changes` means the verification service found repairable
       *  issues and the bounded repair loop may address them. */
      const verifyCandidate = async (): Promise<{
        verdict: 'verified' | 'needs_changes' | 'failed' | 'integrity_failure';
        manifestId?: string;
        candidateTreeSha?: string;
      }> => {
        if (!workspace || !deps.verification) {
          // No workspace/verifier: agent self-report is not verification.
          const allCompleted = result.agentOutcomes.every(
            o => o.outcome.status === 'completed',
          );
          await transition('verifying', {
            artifactIds: result.artifactIds,
            reason: 'no verification service configured',
          });
          return { verdict: allCompleted ? 'needs_changes' : 'failed' };
        }
        const identity = await workspace.candidateIdentity();
        const artifactId = createId(ID_PREFIXES.artifact);
        result.artifactIds = [artifactId];
        await transition('verifying', {
          artifactIds: result.artifactIds,
          candidateTreeSha: identity.treeSha,
          patchSha256: identity.patchSha256,
        });
        // Fencing: results are only applied by the current lease holder.
        leases.assertCurrent(lease);
        const manifest = await deps.verification.verify({
          task,
          workspace,
          candidate: {
            patchSha256: identity.patchSha256,
            treeSha: identity.treeSha,
            changedPaths: identity.changedPaths,
            artifactId,
          },
        });
        result.manifestId = manifest.manifestId;
        result.verificationStatus = manifest.verification.status;
        const integrityFailed = manifest.checks.some(
          c =>
            (c.id === 'candidate-integrity' ||
              c.id === 'allowed-paths') &&
            c.status === 'failed',
        );
        const verdict =
          manifest.verification.status === 'verified'
            ? 'verified'
            : integrityFailed
              ? 'integrity_failure'
              : 'needs_changes';
        return {
          verdict,
          manifestId: manifest.manifestId,
          candidateTreeSha: manifest.repository.candidateTreeSha,
        };
      };

      // Bounded repair loop (blueprint `07` §9): each cycle re-plans, re-runs
      // and re-verifies; a new candidate is produced every cycle. Repairs
      // that yield an identical candidate tree count as no-progress.
      const maxRepairs = deps.maxRepairCycles ?? 2;
      const maxNoProgress = deps.maxNoProgressRepairs ?? 1;
      let plan = planner.plan(task);
      result.planId = plan.planId;
      let repairCycle = 0;
      let previousTreeSha: string | undefined;
      let noProgressStreak = 0;

      while (true) {
        if (taskDeadlineExceeded()) {
          await transition('failed', { reason: 'task deadline exceeded' });
          result.status = 'failed';
          return result;
        }
        await transition('running', {
          planId: plan.planId,
          repairCycle,
          workspaceBackend: workspace?.backend,
        });
        const exec = await executePlan(plan);
        if (exec.verdict === 'cancelled' || signal.aborted) {
          await transition('cancelled');
          result.status = 'cancelled';
          return result;
        }
        if (exec.verdict === 'failed') {
          await transition('failed', {
            reason: exec.error ?? 'plan execution failed',
          });
          result.status = 'failed';
          return result;
        }

        const { verdict, manifestId, candidateTreeSha } =
          await verifyCandidate();
        const priorTreeSha = previousTreeSha;
        if (candidateTreeSha) {
          noProgressStreak =
            candidateTreeSha === priorTreeSha ? noProgressStreak + 1 : 0;
          previousTreeSha = candidateTreeSha;
        }
        if (verdict === 'verified') {
          await transition('verified', { manifestId });
          result.status = 'verified';
          return result;
        }
        await transition(
          verdict === 'integrity_failure' ? 'failed' : verdict,
          {
            manifestId,
            reason:
              verdict === 'integrity_failure'
                ? 'integrity_failure: trust violation detected by verifier'
                : undefined,
            repairCycle,
            candidateTreeSha,
            previousCandidateTreeSha: priorTreeSha,
            noProgressStreak,
          },
        );
        result.status = verdict;
        if (
          verdict === 'failed' ||
          verdict === 'integrity_failure' ||
          repairCycle >= maxRepairs ||
          noProgressStreak > maxNoProgress
        ) {
          if (verdict !== 'failed' && verdict !== 'integrity_failure' && noProgressStreak > maxNoProgress) {
            await transition('failed', {
              reason: `no progress: ${noProgressStreak} consecutive repairs produced identical candidate ${candidateTreeSha}`,
              repairCycle,
            });
            result.status = 'failed';
          }
          return result;
        }
        // needs_changes → bounded repair cycle.
        repairCycle++;
        await transition('planning', {
          repairCycle,
          candidateTreeSha,
          previousCandidateTreeSha: priorTreeSha,
          reason: 'verification requested changes',
        });
        plan = planner.plan(task);
        result.planId = plan.planId;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      try {
        await transition('failed', { reason: message });
      } catch {
        // best-effort status update
      }
      result.status = 'failed';
      return result;
    } finally {
      clearInterval(heartbeat);
      try {
        leases.release(lease);
      } catch {
        // ignore
      }
      if (workspace) {
        await workspace.destroy().catch(() => undefined);
      }
    }
  }

  return { runTask, leases };
}

export type WorkflowWorker = ReturnType<typeof createWorkflowWorker>;
