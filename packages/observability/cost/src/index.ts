import { AITOOLKITError } from '@ai-toolkit/provider';

export type CostRecord = {
  readonly id: string;
  readonly modelId: string;
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly cost: number;
  readonly currency: string;
  readonly timestamp: number;
};

export interface CostTracker {
  recordCost(record: CostRecord): Promise<void>;
  getTotalCost(): Promise<number>;
  getCostByModel(modelId: string): Promise<number>;
  listRecords(): Promise<readonly CostRecord[]>;
}

export interface CostEngine {
  registerTracker(name: string, tracker: CostTracker): void;
  getTracker(name: string): CostTracker | undefined;
  recordCost(record: CostRecord): Promise<void>;
  getTotalCost(): Promise<number>;
}

export class CostError extends AITOOLKITError {
  constructor(message: string) {
    super({ name: 'AI_CostError', message });
  }
}

export function createInMemoryCostTracker(): CostTracker {
  const records: CostRecord[] = [];
  return {
    async recordCost(record) {
      if (!record.id || !record.modelId) {
        throw new CostError('Cost record id and modelId must be non-empty.');
      }
      if (!Number.isFinite(record.cost) || record.cost < 0) {
        throw new CostError('Cost record cost must be a non-negative number.');
      }
      records.push({ ...record });
    },
    async getTotalCost() {
      return records.reduce((sum, record) => sum + record.cost, 0);
    },
    async getCostByModel(modelId) {
      return records
        .filter(record => record.modelId === modelId)
        .reduce((sum, record) => sum + record.cost, 0);
    },
    async listRecords() {
      return [...records];
    },
  };
}

export function createCostEngine(
  defaultTracker: CostTracker = createInMemoryCostTracker(),
): CostEngine {
  const trackers = new Map<string, CostTracker>([['default', defaultTracker]]);
  const resolve = () => trackers.values().next().value ?? defaultTracker;
  return {
    registerTracker(name, tracker) {
      if (!name) throw new CostError('Tracker name must be non-empty.');
      trackers.set(name, tracker);
    },
    getTracker: name => trackers.get(name),
    async recordCost(record) {
      await Promise.all(
        [...trackers.values()].map(tracker => tracker.recordCost(record)),
      );
    },
    getTotalCost: () => resolve().getTotalCost(),
  };
}

export type {
  PriceEntry,
  PriceTable,
  PricedUsage,
  TokenUsage,
} from './pricing';
export { loadPriceTable, priceUsage } from './pricing';
