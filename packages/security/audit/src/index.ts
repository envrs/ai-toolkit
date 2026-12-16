import { AITOOLKITError } from '@ai-toolkit/provider';

export type AuditEntry = {
  readonly id: string;
  readonly action: string;
  readonly actor: string;
  readonly resource: string;
  readonly timestamp: number;
  readonly result: boolean;
};

export type AuditQuery = {
  readonly action?: string;
  readonly actor?: string;
  readonly resource?: string;
  readonly result?: boolean;
};

export interface AuditLogger {
  log(entry: AuditEntry): Promise<void>;
  query(filter: AuditQuery): Promise<readonly AuditEntry[]>;
}

export interface AuditEngine {
  registerLogger(name: string, logger: AuditLogger): void;
  getLogger(name: string): AuditLogger | undefined;
  log(entry: AuditEntry): Promise<void>;
  query(filter?: AuditQuery): Promise<readonly AuditEntry[]>;
}

function auditError(message: string): AITOOLKITError {
  return new AITOOLKITError({ name: 'AI_AuditError', message });
}

export function createAuditLogger(
  initialEntries: readonly AuditEntry[] = [],
): AuditLogger {
  const entries: AuditEntry[] = [...initialEntries];

  return {
    async log(entry) {
      if (!entry.id) throw auditError('Audit entry id must be non-empty.');
      if (!entry.action)
        throw auditError('Audit entry action must be non-empty.');
      entries.push(entry);
    },

    async query(filter: AuditQuery = {}) {
      return entries.filter(
        entry =>
          (filter.action === undefined || entry.action === filter.action) &&
          (filter.actor === undefined || entry.actor === filter.actor) &&
          (filter.resource === undefined ||
            entry.resource === filter.resource) &&
          (filter.result === undefined || entry.result === filter.result),
      );
    },
  };
}

export function createAuditEngine(defaultLogger?: AuditLogger): AuditEngine {
  const loggers = new Map<string, AuditLogger>();
  const fallback = defaultLogger ?? createAuditLogger();
  loggers.set('default', fallback);

  return {
    registerLogger(name, logger) {
      if (!name) throw auditError('Audit logger name must be non-empty.');
      loggers.set(name, logger);
    },
    getLogger: name => loggers.get(name),
    async log(entry) {
      // Every registered sink receives the record; a failing sink is reported
      // only after all sinks have attempted to persist the audit trail.
      const results = await Promise.allSettled(
        [...loggers.values()].map(logger => logger.log(entry)),
      );
      const failure = results.find(
        (result): result is PromiseRejectedResult =>
          result.status === 'rejected',
      );
      if (failure) throw failure.reason;
    },
    async query(filter = {}) {
      const perLogger = await Promise.all(
        [...loggers.values()].map(logger => logger.query(filter)),
      );
      const seen = new Set<string>();
      const merged: AuditEntry[] = [];
      for (const entries of perLogger) {
        for (const entry of entries) {
          if (seen.has(entry.id)) continue;
          seen.add(entry.id);
          merged.push(entry);
        }
      }
      return merged.sort((a, b) => a.timestamp - b.timestamp);
    },
  };
}
