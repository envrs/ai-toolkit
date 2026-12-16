export type Dataset = {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly version: string;
  readonly data: readonly Record<string, unknown>[];
};

export interface DatasetManager {
  createDataset(dataset: Dataset): Promise<void>;
  getDataset(id: string): Promise<Dataset | undefined>;
  listDatasets(): Promise<readonly Dataset[]>;
  deleteDataset(id: string): Promise<void>;
}

export interface DatasetsEngine {
  registerManager(name: string, manager: DatasetManager): void;
  getManager(name: string): DatasetManager | undefined;
  createDataset(dataset: Dataset): Promise<void>;
  getDataset(id: string): Promise<Dataset | undefined>;
  listDatasets(): Promise<readonly Dataset[]>;
  deleteDataset(id: string): Promise<void>;
}

export interface ManagedDatasetManager extends DatasetManager {
  getDatasetVersion(id: string, version: string): Promise<Dataset | undefined>;
  listVersions(id: string): Promise<readonly string[]>;
  deleteVersion(id: string, version: string): Promise<void>;
}

export class DatasetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AI_DatasetError';
  }
}

export function createDatasetManager(): ManagedDatasetManager {
  const datasets = new Map<string, Dataset[]>();

  const copy = (dataset: Dataset): Dataset => ({
    ...dataset,
    data: dataset.data.map(entry => ({ ...entry })),
  });

  return {
    async createDataset(dataset) {
      if (!dataset.id || !dataset.name || !dataset.version) {
        throw new DatasetError(
          'Dataset id, name, and version must be non-empty.',
        );
      }
      if (!Array.isArray(dataset.data)) {
        throw new DatasetError('Dataset data must be an array.');
      }
      const versions = datasets.get(dataset.id) ?? [];
      if (versions.some(existing => existing.version === dataset.version)) {
        throw new DatasetError(
          `Dataset "${dataset.id}" version "${dataset.version}" already exists.`,
        );
      }
      versions.push(copy(dataset));
      datasets.set(dataset.id, versions);
    },

    async getDataset(id) {
      const versions = datasets.get(id);
      if (!versions || versions.length === 0) return undefined;
      return copy(versions[versions.length - 1]!);
    },

    async getDatasetVersion(id, version) {
      const versioned = (datasets.get(id) ?? []).find(
        dataset => dataset.version === version,
      );
      return versioned ? copy(versioned) : undefined;
    },

    async listVersions(id) {
      return (datasets.get(id) ?? []).map(dataset => dataset.version);
    },

    async listDatasets() {
      return [...datasets.values()].map(versions =>
        copy(versions[versions.length - 1]!),
      );
    },

    async deleteDataset(id) {
      datasets.delete(id);
    },

    async deleteVersion(id, version) {
      const versions = datasets.get(id) ?? [];
      const next = versions.filter(dataset => dataset.version !== version);
      if (next.length === versions.length) return;
      if (next.length === 0) datasets.delete(id);
      else datasets.set(id, next);
    },
  };
}

export function createDatasetsEngine(
  defaultManager: DatasetManager = createDatasetManager(),
): DatasetsEngine {
  const managers = new Map<string, DatasetManager>([
    ['default', defaultManager],
  ]);
  const resolve = (): DatasetManager =>
    [...managers.values()].at(-1) ?? defaultManager;

  return {
    registerManager(name, manager) {
      if (!name)
        throw new DatasetError('Dataset manager name must be non-empty.');
      managers.set(name, manager);
    },
    getManager: name => managers.get(name),
    createDataset: dataset => resolve().createDataset(dataset),
    getDataset: id => resolve().getDataset(id),
    listDatasets: () => resolve().listDatasets(),
    deleteDataset: id => resolve().deleteDataset(id),
  };
}
