import { describe, expect, it } from 'vitest';
import { QueueError, createQueue, createQueueManager } from './index';

function item(
  id: string,
  priority: number,
  status: 'pending' | 'processing' | 'completed' | 'failed' = 'pending',
) {
  return { id, workflowId: 'wf', payload: {}, priority, status };
}

describe('createQueue', () => {
  it('dequeues by priority with FIFO ordering for ties', async () => {
    const queue = createQueue('q');
    await queue.enqueue(item('low', 10));
    await queue.enqueue(item('high-1', 1));
    await queue.enqueue(item('high-2', 1));

    expect(await queue.size()).toBe(3);
    expect(await queue.peek()).toMatchObject({
      id: 'high-1',
      status: 'pending',
    });

    const first = await queue.dequeue();
    const second = await queue.dequeue();
    expect(first).toMatchObject({ id: 'high-1', status: 'processing' });
    expect(second).toMatchObject({ id: 'high-2', status: 'processing' });
    expect(queue.get('high-1')?.status).toBe('processing');
    expect(await queue.size()).toBe(1);
    expect(await queue.peek()).toMatchObject({ id: 'low' });
  });

  it('tracks completion and failure of processing items', async () => {
    const queue = createQueue('q');
    await queue.enqueue(item('a', 1));
    await queue.enqueue(item('b', 2));

    expect(await queue.complete('a')).toBe(false);
    await queue.dequeue();
    expect(await queue.complete('a')).toBe(true);
    expect(await queue.complete('a')).toBe(false);

    await queue.dequeue();
    expect(await queue.fail('b')).toBe(true);
    expect(await queue.fail('b')).toBe(false);
    expect(await queue.dequeue()).toBeUndefined();
    expect(queue.list().map(entry => entry.status)).toEqual([
      'completed',
      'failed',
    ]);
  });

  it('validates items and duplicates', async () => {
    const queue = createQueue('q');
    await queue.enqueue(item('a', 1));
    await expect(queue.enqueue(item('a', 1))).rejects.toThrow(QueueError);
    await expect(queue.enqueue({ ...item('b', 1), id: '' })).rejects.toThrow(
      QueueError,
    );
    await expect(
      queue.enqueue({ ...item('b', 1), workflowId: '' }),
    ).rejects.toThrow(QueueError);
    await expect(
      queue.enqueue({ ...item('b', 1), priority: Number.POSITIVE_INFINITY }),
    ).rejects.toThrow(QueueError);
  });
});

describe('createQueueManager', () => {
  it('creates, lists, and retrieves queues without duplicates', () => {
    const manager = createQueueManager();
    const queue = manager.createQueue('tasks');
    expect(manager.getQueue('tasks')).toBe(queue);
    expect(manager.listQueues()).toEqual([queue]);
    expect(() => manager.createQueue('tasks')).toThrow(QueueError);
    expect(() => manager.createQueue('')).toThrow(QueueError);
  });
});
