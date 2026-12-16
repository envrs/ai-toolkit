export type NetworkPolicy = {
  readonly allowList: readonly string[];
  readonly denyList: readonly string[];
  readonly allowPorts: readonly number[];
};

export interface NetworkStats {
  readonly bytesIn: number;
  readonly bytesOut: number;
}

export interface NetworkManager {
  restrict(policy: NetworkPolicy): void;
  isAllowed(url: string): boolean;
  getStats(): NetworkStats;
  recordTraffic(bytesIn: number, bytesOut: number): void;
  getPolicy(): NetworkPolicy | undefined;
}

export interface SandboxNetwork {
  createNetwork(sandboxId: string): NetworkManager;
  getNetwork(sandboxId: string): NetworkManager | undefined;
  restrict(sandboxId: string, policy: NetworkPolicy): void;
}

export class NetworkPolicyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AI_NetworkPolicyError';
  }
}

const DENY_ALL: NetworkPolicy = { allowList: [], denyList: [], allowPorts: [] };

function hostMatches(pattern: string, hostname: string): boolean {
  const normalizedPattern = pattern.toLowerCase();
  const normalizedHost = hostname.toLowerCase();
  if (normalizedPattern === '*') return true;
  if (normalizedPattern.startsWith('*.')) {
    const suffix = normalizedPattern.slice(1); // .example.com
    return (
      normalizedHost.endsWith(suffix) && normalizedHost.length > suffix.length
    );
  }
  return normalizedPattern === normalizedHost;
}

export function validateNetworkPolicy(policy: NetworkPolicy): void {
  if (!Array.isArray(policy.allowList) || !Array.isArray(policy.denyList)) {
    throw new NetworkPolicyError('Network policy lists must be arrays.');
  }
  for (const port of policy.allowPorts) {
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new NetworkPolicyError(`Invalid allowed port "${port}".`);
    }
  }
}

export function createNetworkManager(
  initialPolicy: NetworkPolicy = DENY_ALL,
): NetworkManager {
  validateNetworkPolicy(initialPolicy);
  let policy: NetworkPolicy = {
    allowList: [...initialPolicy.allowList],
    denyList: [...initialPolicy.denyList],
    allowPorts: [...initialPolicy.allowPorts],
  };
  let bytesIn = 0;
  let bytesOut = 0;

  return {
    restrict(next) {
      validateNetworkPolicy(next);
      policy = {
        allowList: [...next.allowList],
        denyList: [...next.denyList],
        allowPorts: [...next.allowPorts],
      };
    },

    isAllowed(url) {
      let parsed: URL;
      try {
        parsed = new URL(url);
      } catch {
        return false;
      }
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return false;
      }
      const hostname = parsed.hostname;
      if (policy.denyList.some(pattern => hostMatches(pattern, hostname))) {
        return false;
      }
      if (!policy.allowList.some(pattern => hostMatches(pattern, hostname))) {
        return false;
      }
      const port = parsed.port
        ? Number(parsed.port)
        : parsed.protocol === 'https:'
          ? 443
          : 80;
      return policy.allowPorts.includes(port);
    },

    getStats: () => ({ bytesIn, bytesOut }),

    recordTraffic(nextIn, nextOut) {
      if (
        !Number.isFinite(nextIn) ||
        !Number.isFinite(nextOut) ||
        nextIn < 0 ||
        nextOut < 0
      ) {
        throw new NetworkPolicyError('Traffic counters must be non-negative.');
      }
      bytesIn += nextIn;
      bytesOut += nextOut;
    },

    getPolicy: () => ({
      allowList: [...policy.allowList],
      denyList: [...policy.denyList],
      allowPorts: [...policy.allowPorts],
    }),
  };
}

export function createSandboxNetwork(): SandboxNetwork {
  const networks = new Map<string, NetworkManager>();

  return {
    createNetwork(sandboxId) {
      if (!sandboxId)
        throw new NetworkPolicyError('Sandbox id must be non-empty.');
      if (networks.has(sandboxId)) {
        throw new NetworkPolicyError(
          `Network for "${sandboxId}" already exists.`,
        );
      }
      const network = createNetworkManager();
      networks.set(sandboxId, network);
      return network;
    },

    getNetwork: sandboxId => networks.get(sandboxId),

    restrict(sandboxId, policy) {
      const network = networks.get(sandboxId);
      if (!network) {
        throw new NetworkPolicyError(`Network for "${sandboxId}" not found.`);
      }
      network.restrict(policy);
    },
  };
}
