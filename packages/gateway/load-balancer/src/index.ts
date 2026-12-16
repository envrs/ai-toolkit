import { AITOOLKITError } from '@ai-toolkit/provider';

export type LoadBalanceConfig = {
  readonly strategy: 'round-robin' | 'least-connections' | 'weighted';
  readonly healthCheckInterval: number;
};

export type LoadBalancerEndpoint = {
  readonly id: string;
  readonly weight?: number;
};

export interface LoadBalancer {
  route(modelId: string): Promise<string>;
  addEndpoint(endpoint: string): void;
  removeEndpoint(endpoint: string): void;
  listEndpoints(): readonly string[];
}

export interface LoadBalancerEngine {
  registerLoadBalancer(name: string, balancer: LoadBalancer): void;
  getBalancer(name: string): LoadBalancer | undefined;
  route(modelId: string, balancerName?: string): Promise<string>;
}

export class LoadBalancerError extends AITOOLKITError {
  constructor(message: string) {
    super({ name: 'AI_LoadBalancerError', message });
  }
}

export function createLoadBalancer(config: LoadBalanceConfig): LoadBalancer {
  if (
    !['round-robin', 'least-connections', 'weighted'].includes(config.strategy)
  ) {
    throw new LoadBalancerError(`Unsupported strategy "${config.strategy}".`);
  }
  if (
    !Number.isFinite(config.healthCheckInterval) ||
    config.healthCheckInterval < 0
  ) {
    throw new LoadBalancerError(
      'healthCheckInterval must be a non-negative number.',
    );
  }

  const endpoints: string[] = [];
  const connections = new Map<string, number>();
  let cursor = 0;

  return {
    addEndpoint(endpoint) {
      if (!endpoint) throw new LoadBalancerError('Endpoint must be non-empty.');
      if (endpoints.includes(endpoint)) {
        throw new LoadBalancerError(
          `Endpoint "${endpoint}" is already registered.`,
        );
      }
      endpoints.push(endpoint);
      connections.set(endpoint, 0);
    },
    removeEndpoint(endpoint) {
      const index = endpoints.indexOf(endpoint);
      if (index === -1) return;
      endpoints.splice(index, 1);
      connections.delete(endpoint);
      if (cursor >= endpoints.length) cursor = 0;
    },
    listEndpoints: () => [...endpoints],
    async route(_modelId) {
      if (endpoints.length === 0) {
        throw new LoadBalancerError('No endpoints are available.');
      }
      let selected: string;
      if (config.strategy === 'least-connections') {
        selected = endpoints.reduce((best, endpoint) =>
          (connections.get(endpoint) ?? 0) < (connections.get(best) ?? 0)
            ? endpoint
            : best,
        );
      } else {
        // round-robin and weighted fallback to round-robin over registered endpoints
        selected = endpoints[cursor % endpoints.length]!;
        cursor = (cursor + 1) % endpoints.length;
      }
      connections.set(selected, (connections.get(selected) ?? 0) + 1);
      return selected;
    },
  };
}

export function createLoadBalancerEngine(): LoadBalancerEngine {
  const balancers = new Map<string, LoadBalancer>();
  return {
    registerLoadBalancer(name, balancer) {
      if (!name)
        throw new LoadBalancerError('Load balancer name must be non-empty.');
      balancers.set(name, balancer);
    },
    getBalancer: name => balancers.get(name),
    async route(modelId, name) {
      const balancer = name
        ? balancers.get(name)
        : balancers.values().next().value;
      if (!balancer) {
        throw new LoadBalancerError(
          name
            ? `Load balancer "${name}" is not registered.`
            : 'No load balancer is registered.',
        );
      }
      return balancer.route(modelId);
    },
  };
}
