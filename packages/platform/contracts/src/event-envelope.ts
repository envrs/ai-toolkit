export const EVENT_SCHEMA_VERSION = '1.0' as const;

export const DOMAIN_EVENT_TYPES = [
  'task.submitted',
  'task.validated',
  'task.planned',
  'task.started',
  'task.step.started',
  'task.step.completed',
  'tool.requested',
  'tool.authorized',
  'tool.denied',
  'approval.requested',
  'approval.granted',
  'approval.rejected',
  'worker.leased',
  'worker.heartbeat',
  'artifact.created',
  'verification.started',
  'verification.completed',
  'candidate.verified',
  'publication.authorized',
  'draft_pr.created',
  'task.failed',
  'task.cancelled',
] as const;

export type DomainEventType = (typeof DOMAIN_EVENT_TYPES)[number];

export interface EventProducer {
  service: string;
  identity: string;
}

export interface EventEnvelope<TPayload = unknown> {
  eventId: string;
  eventType: DomainEventType | string;
  schemaVersion: string;
  occurredAt: string;
  tenantId?: string;
  projectId?: string;
  aggregateType: string;
  aggregateId: string;
  correlationId: string;
  causationId?: string;
  traceId?: string;
  producer: EventProducer;
  payload: TPayload;
}
