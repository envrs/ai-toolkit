import { describe, expect, it } from 'vitest';
import { ReplayError, createReplayEngine } from './index';

describe('createReplayEngine', () => {
  it('records and replays executions', async () => {
    const engine = createReplayEngine();
    await engine.record('run-1', ['span-1'], ['log-1']);
    const replay = await engine.replay('run-1');
    expect(replay).toEqual({
      executionId: 'run-1',
      traces: ['span-1'],
      logs: ['log-1'],
      deterministic: true,
    });
    await expect(engine.isDeterministic('run-1')).resolves.toBe(true);
    expect(await engine.listRecordings()).toHaveLength(1);
  });
  it('throws for unknown recordings', async () => {
    const engine = createReplayEngine();
    await expect(engine.replay('missing')).rejects.toBeInstanceOf(ReplayError);
    await expect(engine.isDeterministic('missing')).rejects.toThrow(
      /not found/,
    );
    await expect(engine.record('', [], [])).rejects.toThrow(ReplayError);
  });
});
