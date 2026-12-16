export type SandboxConfig = {
  readonly resourceLimits: {
    readonly memoryMB: number;
    readonly cpuSeconds: number;
    readonly maxProcesses: number;
  };
  readonly isolation: 'container' | 'vm' | 'process';
};

export type SandboxResult = {
  readonly sandboxId: string;
  readonly success: boolean;
  readonly output: string;
  readonly error?: Error;
};

export interface Sandbox {
  readonly id: string;
  execute(code: string, config?: SandboxConfig): Promise<SandboxResult>;
  terminate(): Promise<void>;
}

export interface SandboxManager {
  createSandbox(config: SandboxConfig): Sandbox;
  getSandbox(id: string): Sandbox | undefined;
  listSandboxes(): readonly Sandbox[];
  removeSandbox(id: string): boolean;
}

export type SandboxBackendResult = {
  readonly success: boolean;
  readonly output: string;
  readonly error?: Error;
};

export interface SandboxBackend {
  run(options: {
    readonly sandboxId: string;
    readonly code: string;
    readonly config: SandboxConfig;
    readonly abortSignal?: AbortSignal;
  }): Promise<SandboxBackendResult>;
}

export type SandboxManagerOptions = {
  /**
   * Execution backend. Without one, execution fails closed with an explicit
   * error instead of reporting fabricated success.
   */
  readonly backend?: SandboxBackend;
  readonly generateId?: (index: number) => string;
};

export class SandboxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AI_SandboxError';
  }
}

function validateConfig(config: SandboxConfig): void {
  if (
    !Number.isFinite(config.resourceLimits.memoryMB) ||
    config.resourceLimits.memoryMB <= 0
  ) {
    throw new SandboxError('memoryMB must be a positive number.');
  }
  if (
    !Number.isFinite(config.resourceLimits.cpuSeconds) ||
    config.resourceLimits.cpuSeconds <= 0
  ) {
    throw new SandboxError('cpuSeconds must be a positive number.');
  }
  if (
    !Number.isInteger(config.resourceLimits.maxProcesses) ||
    config.resourceLimits.maxProcesses < 1
  ) {
    throw new SandboxError('maxProcesses must be a positive integer.');
  }
  if (!['container', 'vm', 'process'].includes(config.isolation)) {
    throw new SandboxError(`Unsupported isolation "${config.isolation}".`);
  }
}

export function createSandboxManager(
  options: SandboxManagerOptions = {},
): SandboxManager {
  const sandboxes = new Map<string, Sandbox>();
  let counter = 0;

  return {
    createSandbox(config) {
      validateConfig(config);
      const id = options.generateId?.(counter + 1) ?? `sbx_${++counter}`;
      if (sandboxes.has(id)) {
        throw new SandboxError(`Sandbox "${id}" already exists.`);
      }
      let terminated = false;

      const sandbox: Sandbox = {
        id,
        async execute(code, overrideConfig) {
          if (terminated) {
            return {
              sandboxId: id,
              success: false,
              output: '',
              error: new SandboxError(`Sandbox "${id}" has been terminated.`),
            };
          }
          const effective = overrideConfig ?? config;
          try {
            validateConfig(effective);
          } catch (error) {
            return {
              sandboxId: id,
              success: false,
              output: '',
              error:
                error instanceof Error
                  ? error
                  : new SandboxError(String(error)),
            };
          }
          if (!options.backend) {
            return {
              sandboxId: id,
              success: false,
              output: '',
              error: new SandboxError('No sandbox backend is configured.'),
            };
          }
          try {
            const result = await options.backend.run({
              sandboxId: id,
              code,
              config: effective,
            });
            return {
              sandboxId: id,
              success: result.success === true,
              output: result.output ?? '',
              error: result.error,
            };
          } catch (error) {
            return {
              sandboxId: id,
              success: false,
              output: '',
              error:
                error instanceof Error
                  ? error
                  : new SandboxError(String(error)),
            };
          }
        },
        async terminate() {
          terminated = true;
        },
      };

      sandboxes.set(id, sandbox);
      return sandbox;
    },
    getSandbox: id => sandboxes.get(id),
    listSandboxes: () => [...sandboxes.values()],
    removeSandbox: id => sandboxes.delete(id),
  };
}
