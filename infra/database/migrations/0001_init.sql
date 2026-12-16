-- AI Toolkit platform — initial schema (architecture/PLAN/architecture/08 §3).
-- IDs are application-generated prefixed strings (e.g. task_<uuid-hex>).
-- All tenant-scoped tables carry organization_id/project_id for defense in
-- depth; application-level authorization is still required (row-level security
-- is not a substitute).

create table if not exists organizations (
  id text primary key,
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists memberships (
  organization_id text not null references organizations(id),
  user_id text not null,
  role text not null,
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);

create table if not exists projects (
  id text primary key,
  organization_id text not null references organizations(id),
  name text not null,
  policy_id text,
  created_at timestamptz not null default now()
);
create index if not exists projects_org_idx on projects(organization_id);

create table if not exists repositories (
  id text primary key,
  project_id text not null references projects(id),
  provider text not null,
  external_id text not null,
  default_branch text,
  created_at timestamptz not null default now(),
  unique (project_id, provider, external_id)
);
create index if not exists repositories_project_idx on repositories(project_id);

create table if not exists repository_snapshots (
  id text primary key,
  repository_id text not null references repositories(id),
  commit_sha text not null,
  tree_hash text,
  index_status text not null default 'pending',
  snapshot_uri text,
  created_at timestamptz not null default now(),
  unique (repository_id, commit_sha)
);
create index if not exists snapshots_repo_idx on repository_snapshots(repository_id);

create table if not exists tasks (
  id text primary key,
  project_id text not null references projects(id),
  repository_id text references repositories(id),
  base_sha text,
  status text not null,
  spec jsonb not null,
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists tasks_project_idx on tasks(project_id);
create index if not exists tasks_status_idx on tasks(status);

create table if not exists task_plans (
  id text primary key,
  task_id text not null references tasks(id),
  version integer not null,
  graph_json jsonb not null,
  created_at timestamptz not null default now(),
  unique (task_id, version)
);

create table if not exists task_runs (
  id text primary key,
  task_id text not null references tasks(id),
  workflow_id text,
  status text not null,
  attempt integer not null default 1,
  created_at timestamptz not null default now()
);
create index if not exists task_runs_task_idx on task_runs(task_id);

create table if not exists task_steps (
  id text primary key,
  task_run_id text not null references task_runs(id),
  step_key text not null,
  status text not null,
  input_ref text,
  output_ref text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists task_steps_run_idx on task_steps(task_run_id);

create table if not exists agent_runs (
  id text primary key,
  task_step_id text references task_steps(id),
  role text not null,
  model_ref text,
  status text not null,
  budget_json jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists agent_runs_step_idx on agent_runs(task_step_id);

create table if not exists tool_invocations (
  id text primary key,
  agent_run_id text references agent_runs(id),
  capability_id text not null,
  decision_id text,
  status text not null,
  idempotency_key text,
  created_at timestamptz not null default now(),
  unique (agent_run_id, idempotency_key)
);
create index if not exists tool_invocations_run_idx on tool_invocations(agent_run_id);

create table if not exists worker_leases (
  id text primary key,
  worker_id text not null,
  job_id text not null,
  fencing_token bigint not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists worker_leases_job_idx on worker_leases(job_id);

create table if not exists artifacts (
  id text primary key,
  task_id text references tasks(id),
  kind text not null,
  uri text not null,
  sha256 text,
  metadata_json jsonb,
  created_at timestamptz not null default now()
);
create index if not exists artifacts_task_idx on artifacts(task_id);

create table if not exists approvals (
  id text primary key,
  task_id text not null references tasks(id),
  candidate_tree_sha text,
  action text not null,
  approver_id text,
  scope text,
  expires_at timestamptz,
  nonce text,
  created_at timestamptz not null default now()
);
create index if not exists approvals_task_idx on approvals(task_id);

create table if not exists policy_decisions (
  id text primary key,
  principal text not null,
  action text not null,
  resource text,
  decision text not null,
  policy_version text,
  created_at timestamptz not null default now()
);
create index if not exists policy_decisions_principal_idx on policy_decisions(principal);

create table if not exists verifications (
  id text primary key,
  task_id text not null references tasks(id),
  candidate_tree_sha text,
  status text not null,
  manifest_uri text,
  created_at timestamptz not null default now()
);
create index if not exists verifications_task_idx on verifications(task_id);

create table if not exists evidence_items (
  id text primary key,
  verification_id text not null references verifications(id),
  check_id text not null,
  status text not null,
  artifact_id text references artifacts(id),
  created_at timestamptz not null default now()
);
create index if not exists evidence_items_verification_idx on evidence_items(verification_id);

create table if not exists memories (
  id text primary key,
  project_id text not null references projects(id),
  kind text not null,
  content text not null,
  provenance_json jsonb,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists memories_project_idx on memories(project_id);

create table if not exists audit_events (
  id text primary key,
  project_id text,
  actor text not null,
  action text not null,
  target text,
  payload_json jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_events_project_idx on audit_events(project_id);
create index if not exists audit_events_created_idx on audit_events(created_at);

-- Transactional outbox: state changes and event inserts commit together;
-- a relay publishes to the event transport asynchronously (at-least-once).
create table if not exists outbox_events (
  id text primary key,
  aggregate_type text not null,
  aggregate_id text not null,
  event_type text not null,
  payload_json jsonb not null,
  published_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists outbox_events_unpublished_idx
  on outbox_events(created_at) where published_at is null;
