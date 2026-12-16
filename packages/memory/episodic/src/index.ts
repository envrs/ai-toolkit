import { AITOOLKITError } from '@ai-toolkit/provider';

export type EpisodicEvent = {
  readonly id: string;
  readonly eventType: string;
  readonly content: string;
  readonly timestamp: number;
  readonly metadata: Record<string, unknown>;
};

export interface EpisodicStore {
  addEvent(event: EpisodicEvent): void;
  getEvents(type?: string): readonly EpisodicEvent[];
  getEvent(id: string): EpisodicEvent | undefined;
  clear(): void;
}

export interface EpisodicMemory {
  remember(event: EpisodicEvent): void;
  recall(type?: string): readonly EpisodicEvent[];
  forget(maxAge?: number): void;
}

export class EpisodicMemoryError extends AITOOLKITError {
  constructor(message: string) {
    super({ name: 'AI_EpisodicMemoryError', message });
  }
}

function clone(event: EpisodicEvent): EpisodicEvent {
  return { ...event, metadata: { ...event.metadata } };
}

function validate(event: EpisodicEvent): void {
  if (!event.id) {
    throw new EpisodicMemoryError('Episodic event id must be non-empty.');
  }
  if (!event.eventType) {
    throw new EpisodicMemoryError('Episodic event type must be non-empty.');
  }
  if (typeof event.content !== 'string') {
    throw new EpisodicMemoryError('Episodic event content must be a string.');
  }
  if (!Number.isFinite(event.timestamp)) {
    throw new EpisodicMemoryError('Episodic event timestamp must be finite.');
  }
}

export function createEpisodicStore(): EpisodicStore {
  const events = new Map<string, EpisodicEvent>();

  return {
    addEvent(event) {
      validate(event);
      events.set(event.id, clone(event));
    },
    getEvents(type) {
      const list = [...events.values()]
        .map(clone)
        .sort((a, b) => a.timestamp - b.timestamp || a.id.localeCompare(b.id));
      return type ? list.filter(event => event.eventType === type) : list;
    },
    getEvent(id) {
      const event = events.get(id);
      return event ? clone(event) : undefined;
    },
    clear() {
      events.clear();
    },
  };
}

export function createEpisodicMemory(
  store: EpisodicStore = createEpisodicStore(),
): EpisodicMemory {
  const rebuild = (events: readonly EpisodicEvent[]): void => {
    store.clear();
    for (const event of events) store.addEvent(event);
  };

  return {
    remember(event) {
      if (store.getEvent(event.id)) {
        throw new EpisodicMemoryError(
          `Episodic event "${event.id}" already exists.`,
        );
      }
      store.addEvent(event);
    },
    recall: type => store.getEvents(type),
    forget(maxAge) {
      if (maxAge !== undefined && (!Number.isFinite(maxAge) || maxAge < 0)) {
        throw new EpisodicMemoryError('maxAge must be a non-negative number.');
      }
      const cutoff = Date.now() - (maxAge ?? 86400000);
      rebuild(store.getEvents().filter(event => event.timestamp >= cutoff));
    },
  };
}
