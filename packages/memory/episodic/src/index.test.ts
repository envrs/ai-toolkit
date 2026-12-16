import { describe, expect, it } from 'vitest';
import {
  EpisodicMemoryError,
  createEpisodicMemory,
  createEpisodicStore,
} from './index';

function event(
  id: string,
  eventType: string,
  content: string,
  timestamp = Date.now(),
) {
  return { id, eventType, content, timestamp, metadata: { source: 'test' } };
}

describe('createEpisodicMemory', () => {
  it('remembers events and recalls them chronologically by type', () => {
    const memory = createEpisodicMemory();
    memory.remember(event('2', 'chat', 'second', 200));
    memory.remember(event('1', 'tool', 'first', 100));
    memory.remember(event('3', 'chat', 'third', 300));

    expect(memory.recall().map(item => item.id)).toEqual(['1', '2', '3']);
    expect(memory.recall('chat').map(item => item.id)).toEqual(['2', '3']);
    expect(memory.recall('missing')).toEqual([]);
  });

  it('returns defensive copies of events', () => {
    const store = createEpisodicStore();
    const memory = createEpisodicMemory(store);
    memory.remember(event('1', 'chat', 'hello', 100));
    memory.recall()[0]!.metadata.source = 'mutated';
    expect(store.getEvent('1')?.metadata).toEqual({ source: 'test' });
    expect(store.getEvents()).toHaveLength(1);
  });

  it('forgets events older than maxAge', () => {
    const memory = createEpisodicMemory();
    const now = Date.now();
    memory.remember(event('old', 'chat', 'old', now - 5000));
    memory.remember(event('fresh', 'chat', 'fresh', now));
    memory.forget(1000);
    expect(memory.recall().map(item => item.id)).toEqual(['fresh']);
  });

  it('rejects duplicate ids and invalid events', () => {
    const memory = createEpisodicMemory();
    memory.remember(event('1', 'chat', 'x', 100));
    expect(() => memory.remember(event('1', 'chat', 'y', 200))).toThrow(
      EpisodicMemoryError,
    );
    expect(() => memory.remember(event('', 'chat', 'x', 100))).toThrow(
      EpisodicMemoryError,
    );
    expect(() => memory.remember(event('2', '', 'x', 100))).toThrow(
      EpisodicMemoryError,
    );
    expect(() => memory.remember(event('3', 'chat', 'x', Number.NaN))).toThrow(
      EpisodicMemoryError,
    );
    expect(() => memory.forget(-1)).toThrow(EpisodicMemoryError);
  });
});
