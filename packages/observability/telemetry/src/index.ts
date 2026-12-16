import { AITOOLKITError } from '@ai-toolkit/provider';

export type TelemetryEvent = {
  readonly id: string;
  readonly type: string;
  readonly timestamp: number;
  readonly data: Record<string, unknown>;
};

export interface TelemetryCollector {
  collect(event: TelemetryEvent): Promise<void>;
  getEvents(type: string): Promise<readonly TelemetryEvent[]>;
}

export interface TelemetryEngine {
  registerCollector(name: string, collector: TelemetryCollector): void;
  getCollector(name: string): TelemetryCollector | undefined;
  collect(event: TelemetryEvent): Promise<void>;
  getEvents(type: string): Promise<readonly TelemetryEvent[]>;
}

export class TelemetryError extends AITOOLKITError {
  constructor(message: string) {
    super({ name: 'AI_TelemetryError', message });
  }
}

function clone(event: TelemetryEvent): TelemetryEvent {
  return { ...event, data: { ...event.data } };
}

export function createInMemoryTelemetryCollector(): TelemetryCollector {
  const events: TelemetryEvent[] = [];
  return {
    async collect(event) {
      if (!event.id || !event.type) {
        throw new TelemetryError(
          'Telemetry event id and type must be non-empty.',
        );
      }
      if (!Number.isFinite(event.timestamp)) {
        throw new TelemetryError('Telemetry event timestamp must be finite.');
      }
      events.push(clone(event));
    },
    async getEvents(type) {
      return events.filter(event => event.type === type).map(clone);
    },
  };
}

export function createTelemetryEngine(
  defaultCollector: TelemetryCollector = createInMemoryTelemetryCollector(),
): TelemetryEngine {
  const collectors = new Map<string, TelemetryCollector>([
    ['default', defaultCollector],
  ]);

  return {
    registerCollector(name, collector) {
      if (!name) throw new TelemetryError('Collector name must be non-empty.');
      collectors.set(name, collector);
    },
    getCollector: name => collectors.get(name),
    async collect(event) {
      await Promise.all(
        [...collectors.values()].map(collector => collector.collect(event)),
      );
    },
    async getEvents(type) {
      const all = await Promise.all(
        [...collectors.values()].map(c => c.getEvents(type)),
      );
      const seen = new Set<string>();
      return all.flat().filter(event => {
        if (seen.has(event.id)) return false;
        seen.add(event.id);
        return true;
      });
    },
  };
}
