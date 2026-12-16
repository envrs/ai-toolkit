export type TeamMember = {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  readonly capabilities: readonly string[];
};

export type TeamTask = {
  readonly id: string;
  readonly description: string;
  readonly assignedTo: string[];
  readonly completed: boolean;
};

export interface Team {
  addMember(member: TeamMember): void;
  removeMember(memberId: string): boolean;
  getMembers(): readonly TeamMember[];
  assignTask(task: TeamTask): void;
  completeTask(taskId: string): void;
  getTasks(): readonly TeamTask[];
  getProgress(): number;
  coordinate(): Promise<string>;
}

export interface TeamOrchestrator {
  createTeam(name: string): Team;
  getTeam(id: string): Team | undefined;
  listTeams(): readonly Team[];
}

export class TeamError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AI_TeamError';
  }
}

function createTeamInstance(name: string): Team {
  const members = new Map<string, TeamMember>();
  const tasks = new Map<string, TeamTask>();

  return {
    addMember(member) {
      if (!member.id) throw new TeamError('Team member id must be non-empty.');
      if (members.has(member.id)) {
        throw new TeamError(
          `Member "${member.id}" already exists in team "${name}".`,
        );
      }
      members.set(member.id, member);
    },

    removeMember: memberId => members.delete(memberId),

    getMembers: () => [...members.values()],

    assignTask(task) {
      if (!task.id) throw new TeamError('Task id must be non-empty.');
      if (tasks.has(task.id)) {
        throw new TeamError(
          `Task "${task.id}" already exists in team "${name}".`,
        );
      }
      if (task.assignedTo.length === 0) {
        throw new TeamError(
          `Task "${task.id}" must be assigned to at least one member.`,
        );
      }
      for (const memberId of task.assignedTo) {
        if (!members.has(memberId)) {
          throw new TeamError(
            `Task "${task.id}" is assigned to unknown member "${memberId}".`,
          );
        }
      }
      tasks.set(task.id, { ...task, assignedTo: [...task.assignedTo] });
    },

    completeTask(taskId) {
      const task = tasks.get(taskId);
      if (!task)
        throw new TeamError(`Task "${taskId}" not found in team "${name}".`);
      tasks.set(taskId, { ...task, completed: true });
    },

    getTasks: () => [...tasks.values()],

    getProgress() {
      if (tasks.size === 0) return 0;
      const completed = [...tasks.values()].filter(
        task => task.completed,
      ).length;
      return completed / tasks.size;
    },

    async coordinate() {
      if (members.size === 0) return `Team "${name}" has no members.`;
      if (tasks.size === 0) return `Team "${name}" has no tasks assigned.`;

      const next = [...tasks.values()].find(task => !task.completed);
      if (!next) {
        return `Team "${name}" completed all ${tasks.size} task(s).`;
      }
      const assignees = next.assignedTo
        .map(id => members.get(id)?.name ?? id)
        .join(', ');
      return `Team "${name}" next task "${next.description}" assigned to ${assignees}.`;
    },
  };
}

export function createTeamOrchestrator(): TeamOrchestrator {
  const teams = new Map<string, Team>();

  return {
    createTeam(name) {
      if (!name) throw new TeamError('Team name must be non-empty.');
      if (teams.has(name)) {
        throw new TeamError(`Team "${name}" already exists.`);
      }
      const team = createTeamInstance(name);
      teams.set(name, team);
      return team;
    },
    getTeam: id => teams.get(id),
    listTeams: () => [...teams.values()],
  };
}
