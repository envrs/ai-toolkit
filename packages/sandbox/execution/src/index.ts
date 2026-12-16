export type CodeExecutionResult = {
  readonly executionId: string;
  readonly stdout: string;
  readonly stderr: string;
  readonly exitCode: number;
  readonly duration: number;
  readonly success: boolean;
};

export interface CodeExecutor {
  execute(code: string, language: string): Promise<CodeExecutionResult>;
  executeStream(code: string, language: string): AsyncIterable<string>;
}

export interface ResourceLimits {
  readonly memoryMB: number;
  readonly cpuSeconds: number;
}

export interface ExecutionEngine {
  execute(code: string, language: string): Promise<CodeExecutionResult>;
  executeStream(code: string, language: string): AsyncIterable<string>;
  setResourceLimits(limits: ResourceLimits): void;
  getResourceLimits(): ResourceLimits;
}

export type CodeRunnerResult = {
  readonly stdout: string;
  readonly stderr: string;
  readonly exitCode: number;
};

export type CodeRunner = (options: {
  readonly code: string;
  readonly language: string;
  readonly limits: ResourceLimits;
  readonly timeoutMs: number;
}) => Promise<CodeRunnerResult>;

export type ExecutionEngineOptions = {
  /** Language runtime backend. Without one, execution fails closed. */
  readonly run?: CodeRunner;
  readonly timeoutMs?: number;
  readonly memoryMB?: number;
  readonly cpuSeconds?: number;
  readonly generateId?: (index: number) => string;
};

export class CodeExecutionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AI_CodeExecutionError';
  }
}

const DEFAULT_LIMITS: ResourceLimits = { memoryMB: 128, cpuSeconds: 5 };

function validateLimits(limits: ResourceLimits): void {
  if (!Number.isFinite(limits.memoryMB) || limits.memoryMB <= 0) {
    throw new CodeExecutionError('memoryMB must be a positive number.');
  }
  if (!Number.isFinite(limits.cpuSeconds) || limits.cpuSeconds <= 0) {
    throw new CodeExecutionError('cpuSeconds must be a positive number.');
  }
}

export function createExecutionEngine(
  options: ExecutionEngineOptions = {},
): ExecutionEngine {
  let limits: ResourceLimits = {
    memoryMB: options.memoryMB ?? DEFAULT_LIMITS.memoryMB,
    cpuSeconds: options.cpuSeconds ?? DEFAULT_LIMITS.cpuSeconds,
  };
  validateLimits(limits);
  const timeoutMs = options.timeoutMs ?? limits.cpuSeconds * 1000;
  let counter = 0;

  async function runOnce(
    code: string,
    language: string,
  ): Promise<CodeExecutionResult> {
    const startedAt = performance.now();
    counter += 1;
    const executionId = options.generateId?.(counter) ?? `exec_${counter}`;
    const makeResult = (fields: Partial<CodeExecutionResult>) => ({
      executionId,
      stdout: fields.stdout ?? '',
      stderr: fields.stderr ?? '',
      exitCode: fields.exitCode ?? 1,
      duration: Math.max(0, performance.now() - startedAt),
      success: fields.success ?? false,
    });

    if (!options.run) {
      return makeResult({ stderr: 'No code execution backend is configured.' });
    }
    if (timeoutMs <= 0) {
      return makeResult({ stderr: 'Execution timeout must be positive.' });
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([
        options.run({ code, language, limits, timeoutMs }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () =>
              reject(
                new CodeExecutionError(
                  `Execution timed out after ${timeoutMs}ms.`,
                ),
              ),
            timeoutMs,
          );
        }),
      ]);
      const success = result.exitCode === 0;
      return makeResult({
        stdout: result.stdout ?? '',
        stderr: result.stderr ?? '',
        exitCode: result.exitCode,
        success,
      });
    } catch (error) {
      return makeResult({
        stderr: error instanceof Error ? error.message : String(error),
      });
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  }

  return {
    execute: runOnce,

    async *executeStream(code, language) {
      const result = await runOnce(code, language);
      if (result.stdout) {
        for (const line of result.stdout.split('\n')) {
          if (line.length > 0) yield line;
        }
      }
      if (result.stderr) {
        for (const line of result.stderr.split('\n')) {
          if (line.length > 0) yield `stderr: ${line}`;
        }
      }
    },

    setResourceLimits(next) {
      validateLimits(next);
      limits = { ...next };
    },

    getResourceLimits: () => ({ ...limits }),
  };
}
