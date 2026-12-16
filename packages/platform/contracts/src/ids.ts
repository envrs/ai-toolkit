export const ID_PREFIXES = {
  organization: 'org',
  membership: 'mem',
  project: 'proj',
  repository: 'repo',
  snapshot: 'snap',
  task: 'task',
  taskPlan: 'plan',
  taskRun: 'run',
  taskStep: 'step',
  agentRun: 'agent',
  toolInvocation: 'tool',
  workerLease: 'lease',
  artifact: 'art',
  approval: 'appr',
  policyDecision: 'pdec',
  verification: 'ver',
  publication: 'pub',
  evidenceItem: 'evid',
  memory: 'memrec',
  auditEvent: 'audit',
  event: 'evt',
  outboxEvent: 'out',
} as const;

export type IdPrefix = (typeof ID_PREFIXES)[keyof typeof ID_PREFIXES];

const uuid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID().replace(/-/g, '')
    : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 14)}`;

export function createId(prefix: IdPrefix | string): string {
  return `${prefix}_${uuid()}`;
}

export function isIdOf(value: string, prefix: IdPrefix | string): boolean {
  return value.startsWith(`${prefix}_`);
}
