import { describe, expect, it, vi } from 'vitest';
import { createEventBus, createEventEngine } from './index';

const event = {
  id: 'e1',
  type: 'workflow.started',
  data: { id: 'wf' },
  timestamp: 1,
};

describe('createEventBus', () => {
  it('delivers events to matching and wildcard subscribers', async () => {
    const bus = createEventBus();
    const specific = vi.fn();
    const wildcard = vi.fn();
    bus.subscribe('workflow.started', specific);
    bus.subscribe('*', wildcard);

    await bus.publish(event);

    expect(specific).toHaveBeenCalledWith(event);
    expect(wildcard).toHaveBeenCalledWith(event);
    expect(bus.listSubscriptions('workflow.started')).toEqual([specific]);
  });

  it('supports unsubscribe and ignores duplicate subscriptions', () => {
    const bus = createEventBus();
    const handler = vi.fn();
    bus.subscribe('a', handler);
    bus.subscribe('a', handler);
    expect(bus.listSubscriptions('a')).toHaveLength(1);
    expect(bus.unsubscribe('a', handler)).toBe(true);
    expect(bus.unsubscribe('a', handler)).toBe(false);
    expect(bus.listSubscriptions('a')).toEqual([]);
  });

  it('propagates handler failures after invoking all subscribers', async () => {
    const bus = createEventBus();
    const second = vi.fn();
    bus.subscribe('a', async () => {
      throw new Error('handler failed');
    });
    bus.subscribe('a', second);

    await expect(bus.publish({ ...event, type: 'a' })).rejects.toThrow(
      'handler failed',
    );
    expect(second).toHaveBeenCalled();
  });

  it('validates event and subscription types', async () => {
    const bus = createEventBus();
    await expect(bus.publish({ ...event, type: '' })).rejects.toThrow(
      /non-empty/,
    );
    expect(() => bus.subscribe('', vi.fn())).toThrow(/non-empty/);
  });
});

describe('createEventEngine', () => {
  it('supports publish, subscribe, on, and unsubscribe', async () => {
    const engine = createEventEngine();
    const first = vi.fn();
    const second = vi.fn();
    engine.subscribe('x', first);
    engine.on('x', second);

    await engine.publish({ ...event, type: 'x' });
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);

    expect(engine.unsubscribe('x', first)).toBe(true);
    await engine.publish({ ...event, type: 'x' });
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(2);
  });
});
