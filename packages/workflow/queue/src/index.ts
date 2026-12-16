export type QueueItem = {
  readonly id: string;
  readonly workflowId: string;
  readonly payload: Record<string, unknown>;
  readonly priority: number;
  readonly status: 'pending' | 'processing' | 'completed' | 'failed';
};

export interface Queue {
  enqueue(item: QueueItem): Promise<void>;
  dequeue(): Promise<QueueItem | undefined>;
  peek(): Promise<QueueItem | undefined>;
  size(): Promise<number>;
  complete(itemId: string): Promise<boolean>;
  fail(itemId: string): Promise<boolean>;
  get(itemId: string): QueueItem | undefined;
  list(): readonly QueueItem[];
}

export interface QueueManager {
  createQueue(name: string): Queue;
  getQueue(name: string): Queue | undefined;
  listQueues(): readonly Queue[];
}

export class QueueError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AI_QueueError';
  }
}

export function createQueue(name: string): Queue {
  const items = new Map<string, QueueItem>();

  const pending = (): QueueItem[] =>
    [...items.values()]
      .filter(item => item.status === 'pending')
      .sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id));

  return {
    async enqueue(item) {
      if (!item.id) throw new QueueError('Queue item id must be non-empty.');
      if (!item.workflowId) {
        throw new QueueError('Queue item workflowId must be non-empty.');
      }
      if (!Number.isFinite(item.priority)) {
        throw new QueueError('Queue item priority must be finite.');
      }
      if (items.has(item.id)) {
        throw new QueueError(
          `Queue item "${item.id}" already exists in "${name}".`,
        );
      }
      items.set(item.id, { ...item });
    },

    async dequeue() {
      const next = pending()[0];
      if (!next) return undefined;
      const processing: QueueItem = { ...next, status: 'processing' };
      items.set(next.id, processing);
      return processing;
    },

    async peek() {
      const next = pending()[0];
      return next ? { ...next } : undefined;
    },

    async size() {
      return pending().length;
    },

    async complete(itemId) {
      const item = items.get(itemId);
      if (!item || item.status !== 'processing') return false;
      items.set(itemId, { ...item, status: 'completed' });
      return true;
    },

    async fail(itemId) {
      const item = items.get(itemId);
      if (!item || item.status !== 'processing') return false;
      items.set(itemId, { ...item, status: 'failed' });
      return true;
    },

    get: itemId => {
      const item = items.get(itemId);
      return item ? { ...item } : undefined;
    },

    list: () => [...items.values()].map(item => ({ ...item })),
  };
}

export function createQueueManager(): QueueManager {
  const queues = new Map<string, Queue>();

  return {
    createQueue(name) {
      if (!name) throw new QueueError('Queue name must be non-empty.');
      if (queues.has(name)) {
        throw new QueueError(`Queue "${name}" already exists.`);
      }
      const queue = createQueue(name);
      queues.set(name, queue);
      return queue;
    },
    getQueue: name => queues.get(name),
    listQueues: () => [...queues.values()],
  };
}
