import type { RegisteredTool, ToolCapability } from './types';

export interface ToolRegistry {
  register(tool: RegisteredTool): void;
  unregister(capabilityId: string): void;
  get(capabilityId: string): RegisteredTool | undefined;
  list(filter?: { risk?: ToolCapability['risk'] }): ToolCapability[];
}

export function createToolRegistry(tools: RegisteredTool[] = []): ToolRegistry {
  const map = new Map<string, RegisteredTool>();
  for (const t of tools) map.set(t.capability.id, t);
  return {
    register(tool) {
      map.set(tool.capability.id, tool);
    },
    unregister(id) {
      map.delete(id);
    },
    get(id) {
      return map.get(id);
    },
    list(filter) {
      return [...map.values()]
        .map(t => t.capability)
        .filter(c => !filter?.risk || c.risk === filter.risk);
    },
  };
}
