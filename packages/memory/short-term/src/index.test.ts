import { describe, expect, it } from 'vitest';
import {
  ShortTermMemoryError,
  createShortTermMemory,
  createShortTermStore,
  estimateTokens,
} from './index';

function turn(
  content: string,
  timestamp = Date.now(),
  role: 'user' | 'assistant' = 'user',
) {
  return { role, content, timestamp };
}

describe('createShortTermMemory', () => {
  it('remembers and recalls turns with an optional window', () => {
    const memory = createShortTermMemory();
    memory.remember(turn('one', 1));
    memory.remember(turn('two', 2, 'assistant'));
    memory.remember(turn('three', 3));

    expect(memory.recall().map(item => item.content)).toEqual([
      'one',
      'two',
      'three',
    ]);
    expect(memory.recall(2).map(item => item.content)).toEqual([
      'two',
      'three',
    ]);
    expect(memory.recall(0)).toEqual([]);
  });

  it('evicts oldest turns beyond maxTurns', () => {
    const memory = createShortTermMemory({ maxTurns: 2 });
    memory.remember(turn('one', 1));
    memory.remember(turn('two', 2));
    memory.remember(turn('three', 3));
    expect(memory.recall().map(item => item.content)).toEqual(['two', 'three']);
  });

  it('enforces maxTokens by dropping oldest turns', () => {
    const memory = createShortTermMemory({ maxTokens: 4 });
    const long = 'a'.repeat(12); // 3 tokens
    const longer = 'b'.repeat(12); // 3 tokens
    memory.remember(turn(long, 1));
    memory.remember(turn(longer, 2));
    expect(memory.recall().map(item => item.content)).toEqual([longer]);
  });

  it('rejects turns exceeding maxTokens and invalid config/arguments', () => {
    const memory = createShortTermMemory({ maxTokens: 2 });
    expect(() => memory.remember(turn('x'.repeat(20), 1))).toThrow(
      ShortTermMemoryError,
    );
    expect(() => createShortTermMemory({ maxTurns: -1 })).toThrow(
      ShortTermMemoryError,
    );
    expect(() => memory.recall(-1)).toThrow(ShortTermMemoryError);
    expect(() => memory.remember(turn('ok', Number.NaN))).toThrow(
      ShortTermMemoryError,
    );
  });

  it('forgets entries older than maxAge', () => {
    const memory = createShortTermMemory();
    const now = Date.now();
    memory.remember(turn('old', now - 5000));
    memory.remember(turn('fresh', now));
    memory.forget(1000);
    expect(memory.recall().map(item => item.content)).toEqual(['fresh']);
  });

  it('drops expired turns when ttl is configured', () => {
    const store = createShortTermStore({ ttl: 1000 });
    const now = Date.now();
    store.addTurn(turn('old', now - 2000));
    store.addTurn(turn('fresh', now));
    expect(store.getTurns().map(item => item.content)).toEqual(['fresh']);
    store.clear();
    expect(store.getTurns()).toEqual([]);
    expect(estimateTokens('abcd')).toBe(1);
  });
});
