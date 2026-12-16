import { describe, expect, it, vi } from 'vitest';
import { createAuditEngine, createAuditLogger } from './index';

const entry = {
  id: 'a1',
  action: 'tool:execute',
  actor: 'user-1',
  resource: 'shell',
  timestamp: 100,
  result: true,
};

describe('createAuditLogger', () => {
  it('logs and filters entries by action and actor', async () => {
    const logger = createAuditLogger();
    await logger.log(entry);
    await logger.log({
      ...entry,
      id: 'a2',
      action: 'auth:login',
      actor: 'user-2',
    });

    await expect(logger.query({ action: 'auth:login' })).resolves.toEqual([
      expect.objectContaining({ id: 'a2' }),
    ]);
    await expect(logger.query({ actor: 'user-1' })).resolves.toEqual([
      expect.objectContaining({ id: 'a1' }),
    ]);
    await expect(logger.query({})).resolves.toHaveLength(2);
  });

  it('filters by resource and result', async () => {
    const logger = createAuditLogger();
    await logger.log(entry);
    await logger.log({
      ...entry,
      id: 'a2',
      resource: 'files',
      result: false,
    });

    await expect(logger.query({ result: false })).resolves.toEqual([
      expect.objectContaining({ id: 'a2' }),
    ]);
    await expect(logger.query({ resource: 'shell' })).resolves.toHaveLength(1);
  });

  it('validates required fields', async () => {
    const logger = createAuditLogger();
    await expect(logger.log({ ...entry, id: '' })).rejects.toThrow(/non-empty/);
    await expect(logger.log({ ...entry, action: '' })).rejects.toThrow(
      /non-empty/,
    );
  });
});

describe('createAuditEngine', () => {
  it('fan-outs entries to all registered loggers', async () => {
    const engine = createAuditEngine();
    const extra = createAuditLogger();
    const extraLog = vi.spyOn(extra, 'log');
    engine.registerLogger('extra', extra);

    await engine.log(entry);

    expect(extraLog).toHaveBeenCalledWith(entry);
    // default logger recorded too; duplicate id is deduped on query
    await expect(engine.query({})).resolves.toEqual([entry]);
    expect(engine.getLogger('extra')).toBe(extra);
  });

  it('queries and merges entries from multiple loggers sorted by time', async () => {
    const first = createAuditLogger();
    const second = createAuditLogger();
    await second.log({ ...entry, id: 'a2', timestamp: 200 });
    await first.log(entry);
    const engine = createAuditEngine(first);
    engine.registerLogger('second', second);

    await expect(engine.query()).resolves.toEqual([
      entry,
      expect.objectContaining({ id: 'a2', timestamp: 200 }),
    ]);
  });

  it('validates logger names and surfaces sink failures after fan-out', async () => {
    const engine = createAuditEngine();
    const failing = {
      log: vi.fn(async () => {
        throw new Error('disk full');
      }),
      query: vi.fn(async () => []),
    };
    engine.registerLogger('broken', failing);

    await expect(engine.log(entry)).rejects.toThrow('disk full');
    await expect(engine.query()).resolves.toEqual([entry]);
    expect(() => engine.registerLogger('', failing)).toThrow(/non-empty/);
  });
});
