import type { Tool } from '@ai-toolkit/provider-utils';
import { DuplicateToolError, ToolNotFoundError } from './errors';
import type { ToolSet } from './types';

/** A registered tool paired with the name the model calls it by. */
export type RegisteredTool = {
  readonly name: string;
  readonly tool: Tool;
};

export interface ToolRegistry {
  /**
   * Register a tool under `name`.
   *
   * @throws {DuplicateToolError} when the name is taken and `overwrite` is false.
   */
  register(name: string, tool: Tool, options?: { overwrite?: boolean }): void;

  /** Register every entry of a tool set. */
  registerToolSet(tools: ToolSet, options?: { overwrite?: boolean }): void;

  get(name: string): Tool | undefined;

  /** Like {@link get} but throws {@link ToolNotFoundError} when missing. */
  getOrThrow(name: string): Tool;

  has(name: string): boolean;

  remove(name: string): boolean;

  list(): readonly RegisteredTool[];

  listNames(): readonly string[];

  /** Snapshot as the canonical `ToolSet` consumed by `ai-toolkit` core. */
  toToolSet(): ToolSet;

  readonly size: number;
}

export function createToolRegistry(initial?: ToolSet): ToolRegistry {
  const tools = new Map<string, Tool>();

  const registry: ToolRegistry = {
    register(name, tool, options) {
      if (tools.has(name) && !options?.overwrite) {
        throw new DuplicateToolError({ toolName: name });
      }
      tools.set(name, tool);
    },

    registerToolSet(toolSet, options) {
      for (const [name, tool] of Object.entries(toolSet)) {
        registry.register(name, tool, options);
      }
    },

    get: name => tools.get(name),

    getOrThrow(name) {
      const tool = tools.get(name);
      if (tool === undefined) {
        throw new ToolNotFoundError({ toolName: name });
      }
      return tool;
    },

    has: name => tools.has(name),

    remove: name => tools.delete(name),

    list: () => [...tools.entries()].map(([name, tool]) => ({ name, tool })),

    listNames: () => [...tools.keys()],

    toToolSet: () => Object.fromEntries(tools),

    get size() {
      return tools.size;
    },
  };

  if (initial) {
    registry.registerToolSet(initial);
  }

  return registry;
}
