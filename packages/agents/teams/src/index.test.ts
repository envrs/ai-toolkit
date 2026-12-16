import { describe, expect, it } from 'vitest';
import { TeamError, createTeamOrchestrator } from './index';

function makeTeam() {
  const orchestrator = createTeamOrchestrator();
  const team = orchestrator.createTeam('research');
  team.addMember({
    id: 'alice',
    name: 'Alice',
    role: 'researcher',
    capabilities: ['search'],
  });
  team.addMember({
    id: 'bob',
    name: 'Bob',
    role: 'writer',
    capabilities: ['writing'],
  });
  return { orchestrator, team };
}

describe('team orchestrator', () => {
  it('creates, lists, and rejects duplicate teams', () => {
    const orchestrator = createTeamOrchestrator();
    const team = orchestrator.createTeam('alpha');
    expect(orchestrator.getTeam('alpha')).toBe(team);
    expect(orchestrator.listTeams()).toEqual([team]);
    expect(() => orchestrator.createTeam('alpha')).toThrow(TeamError);
    expect(() => orchestrator.createTeam('')).toThrow(TeamError);
  });

  it('manages members and rejects duplicates or empty ids', () => {
    const { team } = makeTeam();
    expect(team.getMembers().map(member => member.id)).toEqual([
      'alice',
      'bob',
    ]);
    expect(() =>
      team.addMember({
        id: 'alice',
        name: 'Alice 2',
        role: 'x',
        capabilities: [],
      }),
    ).toThrow(TeamError);
    expect(() =>
      team.addMember({ id: '', name: 'X', role: 'x', capabilities: [] }),
    ).toThrow(TeamError);
    expect(team.removeMember('bob')).toBe(true);
    expect(team.removeMember('bob')).toBe(false);
  });

  it('assigns and completes tasks while tracking progress', async () => {
    const { team } = makeTeam();
    team.assignTask({
      id: 't1',
      description: 'Collect sources',
      assignedTo: ['alice'],
      completed: false,
    });
    team.assignTask({
      id: 't2',
      description: 'Write summary',
      assignedTo: ['alice', 'bob'],
      completed: false,
    });

    expect(team.getProgress()).toBe(0);
    expect(await team.coordinate()).toMatch(/Collect sources.*Alice/);

    team.completeTask('t1');
    expect(team.getProgress()).toBe(0.5);
    expect(await team.coordinate()).toMatch(/Write summary.*Alice, Bob/);

    team.completeTask('t2');
    expect(team.getProgress()).toBe(1);
    expect(await team.coordinate()).toMatch(/completed all 2/);
  });

  it('validates task assignment and completion', () => {
    const { team } = makeTeam();
    expect(() =>
      team.assignTask({
        id: 't',
        description: 'x',
        assignedTo: ['ghost'],
        completed: false,
      }),
    ).toThrow(TeamError);
    expect(() =>
      team.assignTask({
        id: 't',
        description: 'x',
        assignedTo: [],
        completed: false,
      }),
    ).toThrow(TeamError);
    expect(() => team.completeTask('missing')).toThrow(TeamError);

    team.assignTask({
      id: 't',
      description: 'x',
      assignedTo: ['alice'],
      completed: false,
    });
    expect(() =>
      team.assignTask({
        id: 't',
        description: 'y',
        assignedTo: ['alice'],
        completed: false,
      }),
    ).toThrow(TeamError);
  });

  it('reports empty member and task states in coordinate()', async () => {
    const orchestrator = createTeamOrchestrator();
    const team = orchestrator.createTeam('empty');
    expect(await team.coordinate()).toMatch(/no members/);
    team.addMember({ id: 'a', name: 'A', role: 'r', capabilities: [] });
    expect(await team.coordinate()).toMatch(/no tasks/);
    expect(team.getProgress()).toBe(0);
  });
});
