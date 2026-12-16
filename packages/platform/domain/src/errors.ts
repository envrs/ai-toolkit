import type { TaskStatus } from '@ai-toolkit/platform-contracts';

export class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class InvalidTransitionError extends DomainError {
  constructor(
    message: string,
    readonly from: TaskStatus,
    readonly to: TaskStatus,
  ) {
    super(message);
  }
}

export class ConcurrencyConflictError extends DomainError {
  constructor(
    readonly entityId: string,
    readonly expectedVersion: number,
    readonly actualVersion: number,
  ) {
    super(
      `Concurrency conflict on "${entityId}": expected version ${expectedVersion}, found ${actualVersion}`,
    );
  }
}

export class ValidationError extends DomainError {
  constructor(
    message: string,
    readonly field?: string,
  ) {
    super(message);
  }
}
