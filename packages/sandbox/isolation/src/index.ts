export type IsolationLevel = 'container' | 'vm' | 'process' | 'namespace';

export type IsolationConfig = {
  readonly level: IsolationLevel;
  readonly seccomp?: boolean;
  readonly namespaces?: boolean;
  readonly cgroups?: boolean;
};

export type ResourceLimits = {
  readonly memoryMB: number;
  readonly cpuSeconds: number;
};

export interface Isolator {
  isolate(config: IsolationConfig): Promise<void>;
  release(): Promise<void>;
  getStatus(): IsolationLevel;
  isActive(): boolean;
  getConfig(): IsolationConfig;
}

export interface IsolationEngine {
  createIsolation(config: IsolationConfig): Promise<Isolator>;
  enforce(resourceLimits: ResourceLimits): void;
  getResourceLimits(): ResourceLimits | undefined;
  listIsolators(): readonly Isolator[];
}

export type IsolationEngineOptions = {
  /** Optional backend hook invoked when an isolator is activated/released. */
  readonly apply?: (
    config: IsolationConfig,
    state: 'isolate' | 'release',
  ) => Promise<void> | void;
};

export class IsolationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AI_IsolationError';
  }
}

const LEVELS: readonly IsolationLevel[] = [
  'container',
  'vm',
  'process',
  'namespace',
];

function validateIsolationConfig(config: IsolationConfig): void {
  if (!LEVELS.includes(config.level)) {
    throw new IsolationError(`Unsupported isolation level "${config.level}".`);
  }
  if (config.level === 'vm' && !config.seccomp) {
    throw new IsolationError('VM isolation requires seccomp to be enabled.');
  }
}

function validateResourceLimits(limits: ResourceLimits): void {
  if (!Number.isFinite(limits.memoryMB) || limits.memoryMB <= 0) {
    throw new IsolationError('memoryMB must be a positive number.');
  }
  if (!Number.isFinite(limits.cpuSeconds) || limits.cpuSeconds <= 0) {
    throw new IsolationError('cpuSeconds must be a positive number.');
  }
}

export function createIsolationEngine(
  options: IsolationEngineOptions = {},
): IsolationEngine {
  const isolators: Isolator[] = [];
  let resourceLimits: ResourceLimits | undefined;

  return {
    async createIsolation(config) {
      validateIsolationConfig(config);
      let active = false;
      let released = false;
      let currentConfig = { ...config };

      const isolator: Isolator = {
        async isolate(nextConfig) {
          if (active) throw new IsolationError('Isolator is already active.');
          if (released) throw new IsolationError('Isolator has been released.');
          validateIsolationConfig(nextConfig);
          await options.apply?.(nextConfig, 'isolate');
          currentConfig = { ...nextConfig };
          active = true;
        },

        async release() {
          if (!active) throw new IsolationError('Isolator is not active.');
          await options.apply?.(currentConfig, 'release');
          active = false;
          released = true;
        },

        getStatus: () => currentConfig.level,
        isActive: () => active,
        getConfig: () => ({ ...currentConfig }),
      };

      isolators.push(isolator);
      return isolator;
    },

    enforce(limits) {
      validateResourceLimits(limits);
      resourceLimits = { ...limits };
    },

    getResourceLimits: () =>
      resourceLimits ? { ...resourceLimits } : undefined,

    listIsolators: () => [...isolators],
  };
}
