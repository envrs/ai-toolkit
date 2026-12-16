import { describe, expect, it, vi } from 'vitest';
import {
  ScheduleValidationError,
  createScheduler,
  createSchedulerEngine,
} from './index';

const cronSchedule = {
  id: 's1',
  workflowId: 'wf',
  cron: '0 * * * *',
  trigger: 'cron' as const,
  enabled: true,
};

const eventSchedule = {
  id: 's2',
  workflowId: 'wf-2',
  cron: '* * * * *',
  trigger: 'event' as const,
  enabled: true,
  event: 'file.uploaded',
};

describe('createScheduler', () => {
  it('registers, lists, and cancels schedules', () => {
    const scheduler = createScheduler();
    scheduler.schedule(cronSchedule);
    scheduler.schedule(eventSchedule);
    expect(scheduler.list()).toEqual([cronSchedule, eventSchedule]);
    expect(scheduler.cancel('s1')).toBe(true);
    expect(scheduler.cancel('s1')).toBe(false);
    expect(scheduler.list()).toEqual([eventSchedule]);
  });

  it('triggers enabled matching event schedules only', async () => {
    const onTrigger = vi.fn();
    const scheduler = createScheduler({ onTrigger });
    scheduler.schedule(eventSchedule);
    scheduler.schedule({ ...eventSchedule, id: 'disabled', enabled: false });
    scheduler.schedule(cronSchedule);
    scheduler.schedule({
      ...eventSchedule,
      id: 'wildcard',
      workflowId: 'wf-all',
      event: '*',
    });

    const matched = await scheduler.triggerEvent('file.uploaded');

    expect(matched.map(schedule => schedule.id)).toEqual(['s2', 'wildcard']);
    expect(onTrigger).toHaveBeenCalledTimes(2);
    expect(onTrigger).toHaveBeenCalledWith(eventSchedule, 'file.uploaded');

    expect(await scheduler.triggerEvent('other')).toHaveLength(1);
  });

  it('validates required fields, duplicates, and non-empty patterns', () => {
    const scheduler = createScheduler();
    scheduler.schedule(cronSchedule);
    expect(() => scheduler.schedule(cronSchedule)).toThrow(
      ScheduleValidationError,
    );
    expect(() => scheduler.schedule({ ...cronSchedule, id: '' })).toThrow(
      ScheduleValidationError,
    );
    expect(() =>
      scheduler.schedule({ ...cronSchedule, id: 'x', workflowId: '' }),
    ).toThrow(ScheduleValidationError);
    expect(() =>
      scheduler.schedule({ ...cronSchedule, id: 'x', cron: ' ' }),
    ).toThrow(ScheduleValidationError);
  });

  it('propagates trigger handler failures', async () => {
    const scheduler = createScheduler({
      onTrigger: async () => {
        throw new Error('trigger failed');
      },
    });
    scheduler.schedule(eventSchedule);
    await expect(scheduler.triggerEvent('file.uploaded')).rejects.toThrow(
      'trigger failed',
    );
  });
});

describe('createSchedulerEngine', () => {
  it('routes scheduling to the first registered scheduler or fallback', async () => {
    const engine = createSchedulerEngine();
    const custom = createScheduler();
    engine.registerScheduler('custom', custom);
    expect(engine.getScheduler('custom')).toBe(custom);

    engine.schedule(cronSchedule);
    expect(custom.list()).toEqual([cronSchedule]);
    expect(() => engine.registerScheduler('', custom)).toThrow(
      ScheduleValidationError,
    );

    const emptyEngine = createSchedulerEngine();
    emptyEngine.schedule(cronSchedule);
    expect(emptyEngine.getScheduler('custom')).toBeUndefined();
  });
});
