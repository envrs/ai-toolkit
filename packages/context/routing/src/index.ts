import { AITOOLKITError } from '@ai-toolkit/provider';

export type RouteRule = {
  readonly match: (context: Record<string, unknown>) => boolean;
  readonly priority: number;
  readonly routeTo: string;
};

export type ContextRoute = {
  readonly id: string;
  readonly rules: readonly RouteRule[];
  readonly fallbackRoute: string;
};

export interface ContextRouter {
  readonly id: string;
  addRule(rule: RouteRule): void;
  route(context: Record<string, unknown>): string;
  setFallback(fallback: string): void;
  getRoute(): ContextRoute;
}

export interface RoutingEngine {
  createRouter(id: string, rules?: readonly RouteRule[]): ContextRouter;
  getRouter(id: string): ContextRouter | undefined;
  listRouters(): readonly ContextRouter[];
  route(context: Record<string, unknown>): string;
}

export class RoutingError extends AITOOLKITError {
  constructor(message: string) {
    super({ name: 'AI_RoutingError', message });
  }
}

function validateRule(rule: RouteRule): void {
  if (typeof rule.match !== 'function') {
    throw new RoutingError('Route rule match must be a function.');
  }
  if (!Number.isFinite(rule.priority)) {
    throw new RoutingError('Route rule priority must be a finite number.');
  }
  if (!rule.routeTo) {
    throw new RoutingError('Route rule routeTo must be non-empty.');
  }
}

function sortRules(rules: readonly RouteRule[]): RouteRule[] {
  return [...rules]
    .map((rule, index) => ({ rule, index }))
    .sort((a, b) => b.rule.priority - a.rule.priority || a.index - b.index)
    .map(item => item.rule);
}

export function createContextRouter(
  id: string,
  initialRules: readonly RouteRule[] = [],
  fallbackRoute = '',
): ContextRouter {
  if (!id) throw new RoutingError('Context router id must be non-empty.');
  if (typeof fallbackRoute !== 'string') {
    throw new RoutingError('Fallback route must be a string.');
  }
  for (const rule of initialRules) validateRule(rule);
  let rules = sortRules(initialRules);
  let fallback = fallbackRoute;

  return {
    id,
    addRule(rule) {
      validateRule(rule);
      rules = sortRules([...rules, rule]);
    },
    route(context) {
      if (typeof context !== 'object' || context === null) {
        throw new RoutingError('Routing context must be an object.');
      }
      for (const rule of rules) {
        if (rule.match(context)) return rule.routeTo;
      }
      return fallback;
    },
    setFallback(next) {
      if (typeof next !== 'string') {
        throw new RoutingError('Fallback route must be a string.');
      }
      fallback = next;
    },
    getRoute: () => ({
      id,
      rules: sortRules(rules),
      fallbackRoute: fallback,
    }),
  };
}

export function createRoutingEngine(): RoutingEngine {
  const routers = new Map<string, ContextRouter>();

  return {
    createRouter(id, rules = []) {
      if (routers.has(id)) {
        throw new RoutingError(`Context router "${id}" already exists.`);
      }
      const router = createContextRouter(id, rules);
      routers.set(id, router);
      return router;
    },
    getRouter: id => routers.get(id),
    listRouters: () => [...routers.values()],
    route(context) {
      for (const router of routers.values()) {
        const route = router.route(context);
        if (route) return route;
      }
      return '';
    },
  };
}
