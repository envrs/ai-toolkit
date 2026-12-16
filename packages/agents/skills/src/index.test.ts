import { describe, expect, it, vi } from 'vitest';
import {
  DuplicateSkillError,
  createSkillManager,
  createSkillsEngine,
  type Skill,
} from './index';

const searchSkill: Skill = {
  id: 'skill-1',
  name: 'web-search',
  description: 'Search the web',
  triggers: ['search', 'lookup'],
  executable: true,
};

describe('createSkillManager', () => {
  it('registers, gets, and lists skills', () => {
    const manager = createSkillManager();
    manager.registerSkill(searchSkill);
    expect(manager.getSkill('web-search')).toBe(searchSkill);
    expect(manager.listSkills()).toEqual([searchSkill]);
    expect(manager.getSkill('missing')).toBeUndefined();
  });

  it('rejects duplicate names and empty ids', () => {
    const manager = createSkillManager();
    manager.registerSkill(searchSkill);
    expect(() => manager.registerSkill(searchSkill)).toThrow(
      DuplicateSkillError,
    );
    expect(() =>
      manager.registerSkill({ ...searchSkill, id: '', name: 'other' }),
    ).toThrow(/non-empty/);
  });

  it('runs the loader when loading a known skill', async () => {
    const loader = vi.fn();
    const manager = createSkillManager({ loader });
    manager.registerSkill(searchSkill);

    await expect(manager.loadSkill('web-search')).resolves.toBe(searchSkill);
    expect(loader).toHaveBeenCalledWith(searchSkill);
    await expect(manager.loadSkill('missing')).resolves.toBeUndefined();
  });

  it('propagates loader failures', async () => {
    const manager = createSkillManager({
      loader: async () => {
        throw new Error('unavailable');
      },
    });
    manager.registerSkill(searchSkill);
    await expect(manager.loadSkill('web-search')).rejects.toThrow(
      'unavailable',
    );
  });
});

describe('createSkillsEngine', () => {
  it('loads a skill from the first manager that owns it', async () => {
    const engine = createSkillsEngine();
    const first = createSkillManager();
    const second = createSkillManager();
    second.registerSkill(searchSkill);
    engine.registerManager('first', first);
    engine.registerManager('second', second);

    expect(engine.getManager('first')).toBe(first);
    await expect(engine.loadSkill('web-search')).resolves.toBe(searchSkill);
    await expect(engine.loadSkill('missing')).resolves.toBeUndefined();
  });
});
