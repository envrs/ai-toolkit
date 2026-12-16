import type { Tool, ToolSet } from '@ai-toolkit/tools';

/**
 * Searchable tool catalog.
 *
 * Complements the execution registry (`@ai-toolkit/tools`) with discovery
 * metadata — category, tags, and full-text search over names and descriptions
 * — so callers can select the tools they want before handing a `ToolSet` to a
 * model.
 */

export type ToolCatalogRegistration = {
  readonly description?: string;
  readonly category?: string;
  readonly tags?: readonly string[];
};

export type ToolCatalogEntry = {
  readonly name: string;
  readonly description: string;
  readonly category?: string;
  readonly tags: readonly string[];
  readonly tool: Tool;
};

export interface ToolCatalog {
  add(name: string, tool: Tool, meta?: ToolCatalogRegistration): void;
  remove(name: string): boolean;
  get(name: string): Tool | undefined;
  has(name: string): boolean;
  list(): readonly ToolCatalogEntry[];
  /** Case-insensitive match on name, description, category, or tags. */
  search(query: string): readonly ToolCatalogEntry[];
  filterCategory(category: string): readonly ToolCatalogEntry[];
  filterTag(tag: string): readonly ToolCatalogEntry[];
  toToolSet(): ToolSet;
}

export function createToolCatalog(): ToolCatalog {
  const entries = new Map<string, ToolCatalogEntry>();

  return {
    add(name, tool, meta) {
      entries.set(name, {
        name,
        description: meta?.description ?? tool.description ?? '',
        category: meta?.category,
        tags: meta?.tags ?? [],
        tool,
      });
    },

    remove: name => entries.delete(name),

    get: name => entries.get(name)?.tool,

    has: name => entries.has(name),

    list: () => [...entries.values()],

    search(query) {
      const needle = query.trim().toLowerCase();
      if (needle === '') return [...entries.values()];
      return [...entries.values()].filter(entry => {
        const haystack = [
          entry.name,
          entry.description,
          entry.category ?? '',
          ...entry.tags,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(needle);
      });
    },

    filterCategory: category =>
      [...entries.values()].filter(entry => entry.category === category),

    filterTag: tag =>
      [...entries.values()].filter(entry => entry.tags.includes(tag)),

    toToolSet: () =>
      Object.fromEntries(
        [...entries.values()].map(entry => [entry.name, entry.tool]),
      ),
  };
}
