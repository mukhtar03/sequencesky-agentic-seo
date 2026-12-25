-- SequenceSky Postgres / Supabase Free-Tier Schema with Row-Level Security (RLS)
-- Apply via Supabase SQL Editor or psql "$DATABASE_URL" -f server/src/db/schema.sql

create table if not exists workspaces (
  id text primary key,
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists users (
  id text primary key,
  email text unique not null,
  password_hash text not null,
  workspace_id text not null references workspaces(id) on delete cascade,
  role text not null check (role in ('owner','admin','editor','viewer')),
  created_at timestamptz not null default now()
);

create table if not exists projects (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  name text not null,
  url text not null,
  niche text default '',
  scope_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists campaigns (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  project_id text not null references projects(id) on delete cascade,
  goal text not null,
  stage text not null,
  brief_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists workflow_runs (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  project_id text not null references projects(id) on delete cascade,
  trace_id text not null,
  goal text not null,
  status text not null,
  events_json jsonb not null default '[]'::jsonb,
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists approvals (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  project_id text not null references projects(id) on delete cascade,
  title text not null,
  action_type text not null,
  target text not null,
  status text not null check (status in ('awaiting_approval','approved','rejected','verified','rolled_back')),
  decision_note text,
  decided_by text,
  updated_at timestamptz not null default now()
);

create table if not exists integration_secrets (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  provider text not null,
  encrypted_value text not null,
  redacted_hint text not null,
  updated_at timestamptz not null default now(),
  unique (workspace_id, provider)
);

-- Tenant isolation RLS policies (configure app.workspace_id per transaction)
alter table projects enable row level security;
alter table campaigns enable row level security;
alter table workflow_runs enable row level security;
alter table approvals enable row level security;
alter table integration_secrets enable row level security;

create policy projects_tenant on projects using (workspace_id = current_setting('app.workspace_id', true));
create policy campaigns_tenant on campaigns using (workspace_id = current_setting('app.workspace_id', true));
create policy runs_tenant on workflow_runs using (workspace_id = current_setting('app.workspace_id', true));
create policy approvals_tenant on approvals using (workspace_id = current_setting('app.workspace_id', true));
create policy secrets_tenant on integration_secrets using (workspace_id = current_setting('app.workspace_id', true));
