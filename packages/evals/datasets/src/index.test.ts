import { describe, expect, it } from 'vitest';
import {
  DatasetError,
  createDatasetManager,
  createDatasetsEngine,
} from './index';

const dataset = {
  id: 'qa',
  name: 'QA set',
  description: 'questions',
  version: '1.0.0',
  data: [{ question: '2+2', answer: '4' }],
};

describe('createDatasetManager', () => {
  it('versions datasets and returns the latest by default', async () => {
    const manager = createDatasetManager();
    await manager.createDataset(dataset);
    await manager.createDataset({
      ...dataset,
      version: '1.1.0',
      data: [{ question: '3+3', answer: '6' }],
    });

    expect(await manager.listVersions('qa')).toEqual(['1.0.0', '1.1.0']);
    expect(await manager.getDataset('qa')).toMatchObject({
      version: '1.1.0',
      data: [{ question: '3+3', answer: '6' }],
    });
    expect(await manager.getDatasetVersion('qa', '1.0.0')).toMatchObject({
      version: '1.0.0',
    });
    expect(await manager.listDatasets()).toHaveLength(1);
  });

  it('returns defensive copies', async () => {
    const manager = createDatasetManager();
    await manager.createDataset(dataset);
    const fetched = await manager.getDataset('qa');
    (fetched!.data[0] as Record<string, unknown>).answer = 'mutated';
    expect((await manager.getDatasetVersion('qa', '1.0.0'))!.data[0]).toEqual({
      question: '2+2',
      answer: '4',
    });
  });

  it('rejects duplicates and invalid datasets, and deletes versions', async () => {
    const manager = createDatasetManager();
    await manager.createDataset(dataset);
    await expect(manager.createDataset(dataset)).rejects.toThrow(DatasetError);
    await expect(
      manager.createDataset({ ...dataset, id: '', version: '2' }),
    ).rejects.toThrow(DatasetError);
    await expect(
      manager.createDataset({ ...dataset, version: '' }),
    ).rejects.toThrow(DatasetError);

    await manager.deleteVersion('qa', '1.0.0');
    await expect(manager.getDataset('qa')).resolves.toBeUndefined();
    await expect(manager.getDataset('missing')).resolves.toBeUndefined();
  });
});

describe('createDatasetsEngine', () => {
  it('delegates to the first registered manager', async () => {
    const engine = createDatasetsEngine();
    await engine.createDataset(dataset);
    expect(await engine.getDataset('qa')).toMatchObject({ id: 'qa' });
    expect(await engine.listDatasets()).toHaveLength(1);
    await engine.deleteDataset('qa');
    await expect(engine.getDataset('qa')).resolves.toBeUndefined();

    const custom = createDatasetManager();
    engine.registerManager('custom', custom);
    expect(engine.getManager('custom')).toBe(custom);
    await engine.createDataset({ ...dataset, id: 'other' });
    expect(await custom.getDataset('other')).toBeDefined();
    expect(() => engine.registerManager('', custom)).toThrow(DatasetError);
  });
});
