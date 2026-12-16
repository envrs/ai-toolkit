import type { Tool, ToolSet } from '@ai-toolkit/tools';

/**
 * Tool discovery from external sources (e.g. MCP servers, remote catalogs).
 *
 * Sources are queried for canonical `Tool`s; the engine merges them into one
 * `ToolSet` and tracks name collisions instead of silently overwriting tools.
 */

export type DiscoveredTool = {
  readonly name: string;
  readonly source: string;
  readonly description?: string;
  readonly tool: Tool;
};

export interface ToolSource {
  readonly id: string;
  listTools(): Promise<ToolSet> | ToolSet;
}

export type DiscoveryConflictPolicy = 'error' | 'keep-first' | 'keep-last';

export interface DiscoveryEngine {
  /** Query every source and merge the results. */
  discover(): Promise<readonly DiscoveredTool[]>;
  /** Discovered tools as a canonical `ToolSet` (last discovery if cached). */
  discoverToolSet(): Promise<ToolSet>;
  /** Tools contributed by a single source id. */
  bySource(sourceId: string): readonly DiscoveredTool[];
  /** Names that were provided by more than one source. */
  readonly conflicts: readonly string[];
}

export type DiscoveryEngineOptions = {
  /** How to handle the same tool name coming from multiple sources. Default: `'error'`. */
  readonly onConflict?: DiscoveryConflictPolicy;
};

export function createDiscoveryEngine(
  sources: readonly ToolSource[],
  options: DiscoveryEngineOptions = {},
): DiscoveryEngine {
  const onConflict = options.onConflict ?? 'error';
  const discovered: DiscoveredTool[] = [];
  let conflictNames: string[] = [];

  return {
    async discover() {
      const byName = new Map<string, DiscoveredTool>();
      const conflicts: string[] = [];

      for (const source of sources) {
        const toolSet = await source.listTools();
        for (const [name, tool] of Object.entries(toolSet)) {
          const entry: DiscoveredTool = {
            name,
            source: source.id,
            description: tool.description,
            tool,
          };
          const existing = byName.get(name);
          if (existing === undefined) {
            byName.set(name, entry);
            continue;
          }

          if (!conflicts.includes(name)) conflicts.push(name);

          if (onConflict === 'error') {
            throw new Error(
              `Tool "${name}" was provided by both "${existing.source}" and "${source.id}".`,
            );
          }
          if (onConflict === 'keep-first') continue;
          // keep-last
          byName.set(name, entry);
        }
      }

      discovered.length = 0;
      discovered.push(...byName.values());
      conflictNames = conflicts;
      return discovered;
    },

    async discoverToolSet() {
      const tools = await this.discover();
      return Object.fromEntries(tools.map(entry => [entry.name, entry.tool]));
    },

    bySource: sourceId => discovered.filter(entry => entry.source === sourceId),

    get conflicts() {
      return conflictNames;
    },
  };
}

/** Minimal surface of an MCP client needed for discovery. */
export type McpToolProvider = {
  tools(): Promise<ToolSet>;
};

/** Adapt an MCP client's tool listing into a discovery source. */
export function createMcpToolSource(
  client: McpToolProvider,
  id = 'mcp',
): ToolSource {
  return {
    id,
    listTools: () => client.tools(),
  };
}
