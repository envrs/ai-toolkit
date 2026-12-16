import type { ModelDescriptor, RouteDecision, RouteRequest } from './types';
import { NoEligibleModelError } from './types';

function capabilityOk(d: ModelDescriptor, required?: string[]): boolean {
  if (!required?.length) return true;
  return required.every(cap => {
    switch (cap) {
      case 'text':
        return d.capabilities.text;
      case 'tools':
        return d.capabilities.tools;
      case 'vision':
        return d.capabilities.vision;
      case 'structured':
      case 'structuredOutput':
        return d.capabilities.structuredOutput;
      case 'streaming':
        return d.capabilities.streaming;
      default:
        return false;
    }
  });
}

function costMicros(d: ModelDescriptor): number {
  return (
    (d.cost.inputMicrosPerMToken ?? 0) + (d.cost.outputMicrosPerMToken ?? 0)
  );
}

function score(
  d: ModelDescriptor,
  request: RouteRequest,
): { ok: boolean; score: number; reasons: string[] } {
  const reasons: string[] = [];
  if (d.healthy === false)
    return { ok: false, score: 0, reasons: ['unhealthy'] };
  if (
    request.allowedProviders &&
    !request.allowedProviders.includes(d.provider)
  ) {
    return {
      ok: false,
      score: 0,
      reasons: [`provider ${d.provider} not in project allowlist`],
    };
  }
  if (!capabilityOk(d, request.requiredCapabilities)) {
    return { ok: false, score: 0, reasons: ['missing required capabilities'] };
  }
  if (
    request.minContextTokens !== undefined &&
    (d.limits.contextWindowTokens ?? 0) < request.minContextTokens
  ) {
    return { ok: false, score: 0, reasons: ['context window too small'] };
  }
  if (
    request.maxCostMicros !== undefined &&
    d.cost.inputMicrosPerMToken !== undefined &&
    d.cost.inputMicrosPerMToken > request.maxCostMicros
  ) {
    return { ok: false, score: 0, reasons: ['cost exceeds budget'] };
  }
  if (
    request.minQualityTier !== undefined &&
    (d.qualityTier ?? 0) < request.minQualityTier
  ) {
    return { ok: false, score: 0, reasons: ['quality tier too low'] };
  }

  // Score: quality first for hard tasks, then cost efficiency, latency match.
  let s = (d.qualityTier ?? 1) * 100;
  s -= Math.min(costMicros(d) / 1000, 50); // cheaper is better, capped
  if (request.preferredLatency && d.latencyClass === request.preferredLatency)
    s += 10;
  if (d.quotaRemaining !== undefined && d.quotaRemaining <= 0) {
    return { ok: false, score: 0, reasons: ['quota exhausted'] };
  }
  reasons.push(`quality=${d.qualityTier ?? 'unset'}`, `cost=${costMicros(d)}`);
  return { ok: true, score: s, reasons };
}

export interface ModelRouter {
  register(descriptor: ModelDescriptor): void;
  unregister(modelRef: string): void;
  list(): ModelDescriptor[];
  route(request: RouteRequest): RouteDecision;
}

export function createModelRouter(
  descriptors: ModelDescriptor[] = [],
): ModelRouter {
  const registry = new Map<string, ModelDescriptor>();
  for (const d of descriptors) registry.set(d.modelRef, d);

  return {
    register(d) {
      registry.set(d.modelRef, d);
    },
    unregister(ref) {
      registry.delete(ref);
    },
    list() {
      return [...registry.values()];
    },
    route(request) {
      const candidates = [...registry.values()]
        .map(d => ({ d, ...score(d, request) }))
        .filter(c => c.ok)
        .sort((a, b) => b.score - a.score);
      const best = candidates[0];
      if (!best) {
        throw new NoEligibleModelError(
          `No eligible model for request: ${JSON.stringify(request)}`,
        );
      }
      return {
        modelRef: best.d.modelRef,
        provider: best.d.provider,
        reasons: best.reasons,
        score: best.score,
      };
    },
  };
}
