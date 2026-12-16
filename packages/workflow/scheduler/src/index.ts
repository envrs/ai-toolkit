export type Schedule = {
  readonly id: string;
  readonly workflowId: string;
  readonly cron: string;
  readonly trigger: 'cron' | 'event';
  readonly enabled: boolean;
  /** Event name matched when trigger is 'event'. */
  readonly event?: string;
};

export interface Scheduler {
  schedule(schedule: Schedule): void;
  cancel(id: string): boolean;
  list(): readonly Schedule[];
  triggerEvent(event: string): Promise<readonly Schedule[]>;
}

export interface SchedulerEngine {
  registerScheduler(name: string, scheduler: Scheduler): void;
  getScheduler(name: string): Scheduler | undefined;
  schedule(schedule: Schedule): void;
}

export type SchedulerOptions = {
  /** Called for every enabled schedule triggered by an event. */
  readonly onTrigger?: (
    schedule: Schedule,
    event: string,
  ) => Promise<void> | void;
};

export class ScheduleValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AI_ScheduleValidationError';
  }
}

export function createScheduler(options: SchedulerOptions = {}): Scheduler {
  const schedules = new Map<string, Schedule>();

  return {
    schedule(schedule) {
      if (!schedule.id || !schedule.workflowId) {
        throw new ScheduleValidationError(
          'Schedule id and workflowId must be non-empty.',
        );
      }
      if (!schedule.cron.trim()) {
        throw new ScheduleValidationError(
          'Schedule cron/event pattern must be non-empty.',
        );
      }
      if (schedules.has(schedule.id)) {
        throw new ScheduleValidationError(
          `Schedule "${schedule.id}" already exists.`,
        );
      }
      schedules.set(schedule.id, { ...schedule });
    },

    cancel: id => schedules.delete(id),

    list: () => [...schedules.values()],

    async triggerEvent(event) {
      const matched = [...schedules.values()].filter(schedule => {
        if (!schedule.enabled || schedule.trigger !== 'event') return false;
        const name = schedule.event ?? schedule.cron;
        return name === '*' || name === event;
      });
      for (const schedule of matched) {
        await options.onTrigger?.(schedule, event);
      }
      return matched;
    },
  };
}

export function createSchedulerEngine(
  options: SchedulerOptions = {},
): SchedulerEngine {
  const fallback = createScheduler(options);
  const schedulers = new Map<string, Scheduler>();

  return {
    registerScheduler(name, scheduler) {
      if (!name)
        throw new ScheduleValidationError('Scheduler name must be non-empty.');
      schedulers.set(name, scheduler);
    },
    getScheduler: name => schedulers.get(name),
    schedule: schedule => {
      const target = schedulers.values().next().value ?? fallback;
      target.schedule(schedule);
    },
  };
}
