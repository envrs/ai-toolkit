export type Skill = {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly triggers: readonly string[];
  readonly executable: boolean;
};

export interface SkillManager {
  registerSkill(skill: Skill): void;
  getSkill(name: string): Skill | undefined;
  listSkills(): readonly Skill[];
  loadSkill(name: string): Promise<Skill | undefined>;
}

export interface SkillsEngine {
  registerManager(name: string, manager: SkillManager): void;
  getManager(name: string): SkillManager | undefined;
  loadSkill(name: string): Promise<Skill | undefined>;
}

export type SkillManagerOptions = {
  /** Hook invoked when a skill is loaded (e.g. to validate dependencies). */
  readonly loader?: (skill: Skill) => Promise<void> | void;
};

export class DuplicateSkillError extends Error {
  readonly skillName: string;

  constructor(name: string) {
    super(`Skill "${name}" is already registered.`);
    this.name = 'AI_DuplicateSkillError';
    this.skillName = name;
  }
}

export function createSkillManager(
  options: SkillManagerOptions = {},
): SkillManager {
  const skills = new Map<string, Skill>();

  return {
    registerSkill(skill) {
      if (!skill.id || !skill.name) {
        throw new Error('Skill id and name must be non-empty.');
      }
      if (skills.has(skill.name)) {
        throw new DuplicateSkillError(skill.name);
      }
      skills.set(skill.name, skill);
    },

    getSkill: name => skills.get(name),

    listSkills: () => [...skills.values()],

    async loadSkill(name) {
      const skill = skills.get(name);
      if (!skill) return undefined;
      if (options.loader) await options.loader(skill);
      return skill;
    },
  };
}

export function createSkillsEngine(): SkillsEngine {
  const managers = new Map<string, SkillManager>();

  return {
    registerManager: (name, manager) => {
      if (!name) throw new Error('Skills manager name must be non-empty.');
      managers.set(name, manager);
    },
    getManager: name => managers.get(name),
    loadSkill: async name => {
      for (const manager of managers.values()) {
        const skill = await manager.loadSkill(name);
        if (skill) return skill;
      }
      return undefined;
    },
  };
}
