export type Event = {
  readonly id: string;
  readonly type: string;
  readonly data: Record<string, unknown>;
  readonly timestamp: number;
};

export type EventHandler = (event: Event) => Promise<void> | void;

export interface EventBus {
  publish(event: Event): Promise<void>;
  subscribe(type: string, handler: EventHandler): void;
  unsubscribe(type: string, handler: EventHandler): boolean;
  listSubscriptions(type: string): readonly EventHandler[];
}

export interface EventEngine {
  publish(event: Event): Promise<void>;
  subscribe(type: string, handler: EventHandler): void;
  unsubscribe(type: string, handler: EventHandler): boolean;
  on(eventType: string, handler: EventHandler): void;
}

export function createEventBus(): EventBus {
  const subscribers = new Map<string, EventHandler[]>();

  return {
    async publish(event) {
      if (!event.type) throw new Error('Event type must be non-empty.');
      const handlers = [
        ...(subscribers.get(event.type) ?? []),
        ...(subscribers.get('*') ?? []),
      ];
      const results = await Promise.allSettled(
        handlers.map(handler => Promise.resolve().then(() => handler(event))),
      );
      const failure = results.find(
        (result): result is PromiseRejectedResult =>
          result.status === 'rejected',
      );
      if (failure) throw failure.reason;
    },

    subscribe(type, handler) {
      if (!type) throw new Error('Event type must be non-empty.');
      const handlers = subscribers.get(type) ?? [];
      if (!handlers.includes(handler)) {
        subscribers.set(type, [...handlers, handler]);
      }
    },

    unsubscribe(type, handler) {
      const handlers = subscribers.get(type);
      if (!handlers) return false;
      const next = handlers.filter(candidate => candidate !== handler);
      if (next.length === handlers.length) return false;
      if (next.length === 0) subscribers.delete(type);
      else subscribers.set(type, next);
      return true;
    },

    listSubscriptions: type => [...(subscribers.get(type) ?? [])],
  };
}

export function createEventEngine(): EventEngine {
  const bus = createEventBus();
  return {
    publish: event => bus.publish(event),
    subscribe: (type, handler) => bus.subscribe(type, handler),
    unsubscribe: (type, handler) => bus.unsubscribe(type, handler),
    on: (type, handler) => bus.subscribe(type, handler),
  };
}
