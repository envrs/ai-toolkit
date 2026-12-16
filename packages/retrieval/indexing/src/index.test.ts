import { describe, expect, it } from 'vitest';
import {
  IndexingError,
  createIndexingEngine,
  createInMemoryIndexer,
} from './index';

describe('createInMemoryIndexer', () => {
  it('indexes, searches, and removes documents', async () => {
    const indexer = createInMemoryIndexer();
    await indexer.index([
      {
        id: '1',
        content: 'Hello world',
        metadata: { topic: 'greeting' },
        indexed: false,
      },
      { id: '2', content: 'Goodbye moon', metadata: {}, indexed: false },
    ]);
    const results = await indexer.search('hello');
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ id: '1', indexed: true });

    expect(await indexer.search('moon')).toHaveLength(1);
    await indexer.remove('2');
    expect(await indexer.search('moon')).toEqual([]);
    expect(await indexer.search('   ')).toEqual([]);
  });

  it('validates documents', async () => {
    const indexer = createInMemoryIndexer();
    await expect(
      indexer.index([{ id: '', content: 'x', metadata: {}, indexed: false }]),
    ).rejects.toBeInstanceOf(IndexingError);
  });
});

describe('createIndexingEngine', () => {
  it('uses default indexer and supports named indexers', async () => {
    const engine = createIndexingEngine();
    await engine.index([
      { id: '1', content: 'alpha', metadata: {}, indexed: false },
    ]);
    expect(await engine.search('alpha')).toHaveLength(1);

    const custom = createInMemoryIndexer();
    engine.registerIndexer('custom', custom);
    await engine.index(
      [{ id: '2', content: 'beta', metadata: {}, indexed: false }],
      'custom',
    );
    expect(await engine.search('beta', 'custom')).toHaveLength(1);
    expect(engine.getIndexer('custom')).toBe(custom);
  });
});
