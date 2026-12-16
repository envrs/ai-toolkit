import { AITOOLKITError } from '@ai-toolkit/provider';

export type ReplayEntry = {
  readonly executionId: string;
  readonly traces: readonly string[];
  readonly logs: readonly string[];
  readonly deterministic: boolean;
};

export interface ReplayEngine {
  record(
    executionId: string,
    traces: readonly string[],
    logs: readonly string[],
  ): Promise<void>;
  replay(executionId: string): Promise<ReplayEntry>;
  isDeterministic(executionId: string): Promise<boolean>;
  listRecordings(): Promise<readonly ReplayEntry[]>;
}

export class ReplayError extends AITOOLKITError {
  constructor(message: string) {
    super({ name: 'AI_ReplayError', message });
  }
}

export function createReplayEngine(): ReplayEngine {
  const recordings = new Map<string, ReplayEntry>();

  return {
    async record(executionId, traces, logs) {
      if (!executionId)
        throw new ReplayError('Execution id must be non-empty.');
      recordings.set(executionId, {
        executionId,
        traces: [...traces],
        logs: [...logs],
        deterministic: true,
      });
    },
    async replay(executionId) {
      const entry = recordings.get(executionId);
      if (!entry)
        throw new ReplayError(`Replay recording "${executionId}" not found.`);
      return { ...entry, traces: [...entry.traces], logs: [...entry.logs] };
    },
    async isDeterministic(executionId) {
      const entry = recordings.get(executionId);
      if (!entry)
        throw new ReplayError(`Replay recording "${executionId}" not found.`);
      return entry.deterministic;
    },
    async listRecordings() {
      return [...recordings.values()].map(e => ({
        ...e,
        traces: [...e.traces],
        logs: [...e.logs],
      }));
    },
  };
}
