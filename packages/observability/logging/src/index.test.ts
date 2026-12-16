import { describe, expect, it } from 'vitest';
import {
  LoggingError,
  createLoggingEngine,
  createInMemoryLogger,
} from './index';

describe('logging', () => {
  it('logs and queries by level', async () => {
    const logger = createInMemoryLogger();
    await logger.log({
      level: 'info',
      message: 'hi',
      timestamp: 1,
      context: {},
    });
    await logger.log({
      level: 'error',
      message: 'bad',
      timestamp: 2,
      context: {},
    });
    expect(await logger.query('error')).toHaveLength(1);
  });
  it('engine fans out', async () => {
    const engine = createLoggingEngine();
    await engine.log({
      level: 'warn',
      message: 'w',
      timestamp: 1,
      context: {},
    });
    expect(await engine.query('warn')).toHaveLength(1);
    await expect(
      engine.log({ level: '' as any, message: 'x', timestamp: 1, context: {} }),
    ).rejects.toBeInstanceOf(LoggingError);
  });
});
