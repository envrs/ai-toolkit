import type { Agent } from './agent';

/** Named registry of agents. */
export interface AgentRegistry {
  registerAgent(name: string, agent: Agent): void;
  getAgent(name: string): Agent | undefined;
  hasAgent(name: string): boolean;
  removeAgent(name: string): boolean;
  listAgents(): readonly Agent[];
}

export function createAgentRegistry(): AgentRegistry {
  const agents = new Map<string, Agent>();

  return {
    registerAgent: (name, agent) => {
      agents.set(name, agent);
    },
    getAgent: name => agents.get(name),
    hasAgent: name => agents.has(name),
    removeAgent: name => agents.delete(name),
    listAgents: () => [...agents.values()],
  };
}
