import { AITOOLKITError } from '@ai-toolkit/provider';

export type LogEntry = {
  readonly level: 'debug' | 'info' | 'warn' | 'error';
  readonly message: string;
  readonly timestamp: number;
  readonly context: Record<string, unknown>;
};

export interface Logger {
  log(entry: LogEntry): Promise<void>;
  query(level: string): Promise<readonly LogEntry[]>;
}

export interface LoggingEngine {
  registerLogger(name: string, logger: Logger): void;
  getLogger(name: string): Logger | undefined;
  log(entry: LogEntry): Promise<void>;
  query(level: string): Promise<readonly LogEntry[]>;
}

export class LoggingError extends AITOOLKITError {
  constructor(message: string) {
    super({ name: 'AI_LoggingError', message });
  }
}

export function createInMemoryLogger(): Logger {
  const entries: LogEntry[] = [];
  return {
    async log(entry) {
      if (!entry.level || !entry.message) {
        throw new LoggingError(
          'Log entry level and message must be non-empty.',
        );
      }
      entries.push({ ...entry, context: { ...entry.context } });
    },
    async query(level) {
      return entries
        .filter(e => e.level === level)
        .map(e => ({ ...e, context: { ...e.context } }));
    },
  };
}

export function createLoggingEngine(
  defaultLogger: Logger = createInMemoryLogger(),
): LoggingEngine {
  const loggers = new Map<string, Logger>([['default', defaultLogger]]);
  return {
    registerLogger(name, logger) {
      if (!name) throw new LoggingError('Logger name must be non-empty.');
      loggers.set(name, logger);
    },
    getLogger: name => loggers.get(name),
    async log(entry) {
      await Promise.all([...loggers.values()].map(logger => logger.log(entry)));
    },
    async query(level) {
      const all = await Promise.all(
        [...loggers.values()].map(logger => logger.query(level)),
      );
      return all.flat();
    },
  };
}
