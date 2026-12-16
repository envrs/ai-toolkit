import { describe, expect, it } from 'vitest';
import { WindowError, createWindowManager } from './index';

describe('createWindowManager', () => {
  it('tracks token consumption, availability, and overflow', () => {
    const window = createWindowManager({
      maxTokens: 100,
      strategy: 'sliding',
    });
    expect(window.getState()).toEqual({
      totalTokens: 100,
      usedTokens: 0,
      availableTokens: 100,
      overflow: false,
    });
    expect(window.consume(60)).toBe(true);
    expect(window.consume(50)).toBe(false);
    expect(window.getState()).toEqual({
      totalTokens: 100,
      usedTokens: 60,
      availableTokens: 40,
      overflow: false,
    });
    window.trim(20);
    expect(window.consume(40)).toBe(true);
    expect(window.getState()).toMatchObject({
      usedTokens: 80,
      availableTokens: 20,
    });
    window.reset();
    expect(window.getState().usedTokens).toBe(0);
  });

  it('detects overflow when the budget is reconfigured below usage', () => {
    const window = createWindowManager({
      maxTokens: 100,
      strategy: 'sliding',
    });
    window.consume(80);
    window.configure({
      maxTokens: 50,
      strategy: 'summarize',
      compressionThreshold: 0.8,
    });
    expect(window.checkOverflow()).toBe(true);
    expect(window.getState()).toEqual({
      totalTokens: 50,
      usedTokens: 80,
      availableTokens: 0,
      overflow: true,
    });
    window.trim(30);
    expect(window.checkOverflow()).toBe(false);
  });

  it('validates config and token counts', () => {
    expect(() =>
      createWindowManager({ maxTokens: 0, strategy: 'sliding' }),
    ).toThrow(WindowError);
    expect(() =>
      createWindowManager({
        maxTokens: 10,
        strategy: 'invalid' as never,
      }),
    ).toThrow(WindowError);
    expect(() =>
      createWindowManager({
        maxTokens: 10,
        strategy: 'sliding',
        compressionThreshold: 1.5,
      }),
    ).toThrow(WindowError);

    const window = createWindowManager({
      maxTokens: 10,
      strategy: 'expanding',
    });
    expect(() => window.consume(-1)).toThrow(WindowError);
    expect(() => window.trim(Number.NaN)).toThrow(WindowError);
  });
});
