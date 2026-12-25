-- SequenceSky Multi-Tenant Operating System Schema (Migration 001)
-- Covers Tasks 1-5: Supabase Auth profiles, Individual/Agency/Corporation workspaces,
-- 7 roles, clients & staff assignments, teams, brands, sites, projects, agent runs,
-- reports, guest-post & Digital PR records, version-bound approvals, idempotency,
-- encrypted integration secrets, notifications, audit logs, and usage counters.
--
-- Idempotent & safe to re-run in Supabase Dashboard -> SQL Editor.

create table if not exists profiles (
  id uuid primary key,
  email text unique not null,
  full_name text not null default '',
  avatar_url text,
  email_verified boolean not null default false,
  default_workspace_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists workspaces (
  id text primary key,
  name text not null,
  type text not null check (type in ('individual', 'agency', 'corporation')) default 'individual',
  plan_id text not null check (plan_id in ('starter', 'solo', 'agency', 'agency_pro')) default 'starter',
  owner_user_id uuid not null,
  settings_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists workspace_memberships (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  user_id uuid not null,
  email text not null,
  full_name text not null default '',
  role text not null check (role in (
    'owner', 'admin', 'manager', 'member',
    'client_viewer', 'client_approver', 'billing_manager'
  )),
  department text default '',
  approval_budget_limit numeric(12,2),
  status text not null check (status in ('active', 'revoked')) default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, user_id)
);

create table if not exists clients (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  name text not null,
  industry text not null default '',
  status text not null check (status in ('active', 'paused', 'archived')) default 'active',
  portal_enabled boolean not null default false,
  private_agency_notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists client_assignments (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  client_id text not null references clients(id) on delete cascade,
  user_id uuid not null,
  role text not null check (role in ('manager', 'member', 'client_viewer', 'client_approver')),
  created_at timestamptz not null default now(),
  unique (workspace_id, client_id, user_id)
);

create table if not exists brands (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  name text not null,
  description text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists teams (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  name text not null,
  department text not null default 'General',
  brand_id text references brands(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists team_memberships (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  team_id text not null references teams(id) on delete cascade,
  user_id uuid not null,
  role text not null default 'member',
  created_at timestamptz not null default now(),
  unique (team_id, user_id)
);

create table if not exists invitations (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  email text not null,
  role text not null check (role in (
    'admin', 'manager', 'member',
    'client_viewer', 'client_approver', 'billing_manager'
  )),
  client_id text references clients(id) on delete cascade,
  team_id text references teams(id) on delete set null,
  token_hash text not null unique,
  invited_by uuid not null,
  status text not null check (status in ('pending', 'accepted', 'revoked', 'expired')) default 'pending',
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists sites (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  client_id text references clients(id) on delete set null,
  brand_id text references brands(id) on delete set null,
  team_id text references teams(id) on delete set null,
  name text not null,
  url text not null,
  niche text not null default '',
  status text not null default 'active',
  created_at timestamptz not null default now()
);

create table if not exists projects (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  site_id text references sites(id) on delete set null,
  client_id text references clients(id) on delete set null,
  brand_id text references brands(id) on delete set null,
  team_id text references teams(id) on delete set null,
  name text not null,
  url text not null,
  niche text not null default '',
  scope_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists agent_runs (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  user_id uuid not null,
  client_id text references clients(id) on delete set null,
  brand_id text references brands(id) on delete set null,
  site_id text references sites(id) on delete set null,
  project_id text references projects(id) on delete set null,
  department text not null,
  goal text not null,
  status text not null check (status in (
    'idle', 'queued', 'planning', 'researching', 'collaborating',
    'waiting_approval', 'executing', 'verifying', 'completed',
    'warning', 'failed', 'cancelled'
  )),
  steps_json jsonb not null default '[]'::jsonb,
  tool_calls_json jsonb not null default '[]'::jsonb,
  evidence_json jsonb not null default '[]'::jsonb,
  approval_ids_json jsonb not null default '[]'::jsonb,
  result_summary text not null default '',
  related_report_id text,
  related_record_id text,
  error_message text,
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists workflow_events (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  run_id text not null,
  client_id text,
  department text not null default 'orchestrator',
  type text not null,
  message text not null,
  timestamp timestamptz not null default now()
);

create table if not exists reports (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  client_id text references clients(id) on delete set null,
  brand_id text references brands(id) on delete set null,
  site_id text references sites(id) on delete set null,
  team_id text references teams(id) on delete set null,
  department text not null default 'technical-seo',
  agent_run_id text references agent_runs(id) on delete set null,
  report_type text not null check (report_type in (
    'site_audit', 'technical_seo', 'search_intelligence', 'content_analysis',
    'ai_search_visibility', 'guest_post', 'digital_pr', 'campaign', 'executive'
  )),
  title text not null,
  summary text not null default '',
  findings_json jsonb not null default '[]'::jsonb,
  evidence_json jsonb not null default '[]'::jsonb,
  recommendations_json jsonb not null default '[]'::jsonb,
  source_status text not null default 'LOCAL',
  created_by uuid not null,
  created_at timestamptz not null default now()
);

create table if not exists guest_post_records (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  client_id text references clients(id) on delete set null,
  brand_id text references brands(id) on delete set null,
  site_id text references sites(id) on delete set null,
  record_type text not null check (record_type in (
    'opportunity', 'order', 'outreach', 'negotiation', 'verification'
  )),
  title text not null,
  publisher_domain text not null,
  contact_email text,
  contact_status text not null check (contact_status in ('verified', 'unverified', 'unavailable')) default 'unavailable',
  target_url text not null default '',
  anchor_text text not null default '',
  pitch_summary text not null default '',
  client_price numeric(12,2),
  wholesale_price numeric(12,2), -- NEVER returned to client_viewer / client_approver
  private_agency_notes text not null default '', -- NEVER returned to client_viewer / client_approver
  currency text not null default 'USD',
  link_attribute text not null check (link_attribute in ('unknown', 'dofollow', 'nofollow', 'sponsored', 'ugc')) default 'unknown',
  live_url text,
  status text not null default 'discovered',
  evidence_json jsonb not null default '[]'::jsonb,
  timeline_json jsonb not null default '[]'::jsonb,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists pr_records (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  client_id text references clients(id) on delete set null,
  brand_id text references brands(id) on delete set null,
  site_id text references sites(id) on delete set null,
  record_type text not null check (record_type in (
    'campaign', 'press_release', 'media_target', 'coverage'
  )),
  title text not null,
  outlet_name text not null default '',
  contact_email text,
  contact_status text not null check (contact_status in ('verified', 'unverified', 'unavailable')) default 'unavailable',
  coverage_kind text not null check (coverage_kind in ('earned', 'sponsored', 'paid', 'unknown')) default 'unknown',
  summary text not null default '',
  draft_body text not null default '',
  live_url text,
  status text not null default 'draft',
  evidence_json jsonb not null default '[]'::jsonb,
  timeline_json jsonb not null default '[]'::jsonb,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists approvals (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  client_id text references clients(id) on delete set null,
  brand_id text references brands(id) on delete set null,
  site_id text references sites(id) on delete set null,
  agent_run_id text references agent_runs(id) on delete set null,
  related_record_type text,
  related_record_id text,
  title text not null,
  proposed_action text not null,
  reason text not null default '',
  outlet_name text not null default '',
  contact_status text not null check (contact_status in ('verified', 'unverified', 'unavailable')) default 'unavailable',
  recipient text not null default '',
  target_website text not null default '',
  pitch_summary text not null default '',
  anchor_text text not null default '',
  target_url text not null default '',
  price numeric(12,2),
  budget_limit numeric(12,2),
  terms text not null default '',
  risks_json jsonb not null default '[]'::jsonb,
  evidence_json jsonb not null default '[]'::jsonb,
  action_scope text not null,
  version integer not null default 1,
  payload_hash text not null,
  approval_tier text not null check (approval_tier in ('agency_internal', 'client', 'corporate_manager', 'owner')) default 'owner',
  status text not null check (status in ('awaiting_approval', 'approved', 'rejected', 'revoked', 'expired', 'invalidated')) default 'awaiting_approval',
  requested_by_agent text not null default 'orchestrator',
  decided_by uuid,
  decision_note text,
  decided_at timestamptz,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists idempotency_keys (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  scope text not null,
  idem_key text not null,
  response_json jsonb not null,
  created_at timestamptz not null default now(),
  unique (workspace_id, scope, idem_key)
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

create table if not exists notifications (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  user_id uuid,
  type text not null,
  title text not null,
  body text not null default '',
  link text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists audit_logs (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  actor_user_id uuid,
  actor_label text not null,
  action text not null,
  entity_type text not null,
  entity_id text not null default '',
  detail text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists usage_counters (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  period text not null, -- YYYY-MM
  agent_runs_count integer not null default 0,
  reports_count integer not null default 0,
  updated_at timestamptz not null default now(),
  unique (workspace_id, period)
);

-- Indexes
create index if not exists idx_memberships_user on workspace_memberships(user_id);
create index if not exists idx_memberships_ws on workspace_memberships(workspace_id);
create index if not exists idx_clients_ws on clients(workspace_id);
create index if not exists idx_client_assign_user on client_assignments(workspace_id, user_id);
create index if not exists idx_brands_ws on brands(workspace_id);
create index if not exists idx_teams_ws on teams(workspace_id);
create index if not exists idx_sites_ws on sites(workspace_id);
create index if not exists idx_projects_ws on projects(workspace_id);
create index if not exists idx_agent_runs_ws on agent_runs(workspace_id, started_at desc);
create index if not exists idx_workflow_events_ws on workflow_events(workspace_id, timestamp desc);
create index if not exists idx_reports_ws on reports(workspace_id, created_at desc);
create index if not exists idx_gp_ws on guest_post_records(workspace_id, updated_at desc);
create index if not exists idx_pr_ws on pr_records(workspace_id, updated_at desc);
create index if not exists idx_approvals_ws on approvals(workspace_id, status, updated_at desc);
create index if not exists idx_notifications_ws on notifications(workspace_id, created_at desc);
create index if not exists idx_audit_logs_ws on audit_logs(workspace_id, created_at desc);

-- Enable Row-Level Security on every tenant table
alter table profiles enable row level security;
alter table workspaces enable row level security;
alter table workspace_memberships enable row level security;
alter table clients enable row level security;
alter table client_assignments enable row level security;
alter table brands enable row level security;
alter table teams enable row level security;
alter table team_memberships enable row level security;
alter table invitations enable row level security;
alter table sites enable row level security;
alter table projects enable row level security;
alter table agent_runs enable row level security;
alter table workflow_events enable row level security;
alter table reports enable row level security;
alter table guest_post_records enable row level security;
alter table pr_records enable row level security;
alter table approvals enable row level security;
alter table idempotency_keys enable row level security;
alter table integration_secrets enable row level security;
alter table notifications enable row level security;
alter table audit_logs enable row level security;
alter table usage_counters enable row level security;

-- Self-profile RLS policy for Supabase Auth direct access
drop policy if exists profiles_self on profiles;
create policy profiles_self on profiles using (id = auth.uid());

-- Tenant isolation policies keyed by app.workspace_id (enforced by Worker & Postgres transactions)
drop policy if exists clients_tenant on clients;
create policy clients_tenant on clients using (workspace_id = current_setting('app.workspace_id', true));
drop policy if exists brands_tenant on brands;
create policy brands_tenant on brands using (workspace_id = current_setting('app.workspace_id', true));
drop policy if exists teams_tenant on teams;
create policy teams_tenant on teams using (workspace_id = current_setting('app.workspace_id', true));
drop policy if exists sites_tenant on sites;
create policy sites_tenant on sites using (workspace_id = current_setting('app.workspace_id', true));
drop policy if exists projects_tenant on projects;
create policy projects_tenant on projects using (workspace_id = current_setting('app.workspace_id', true));
drop policy if exists agent_runs_tenant on agent_runs;
create policy agent_runs_tenant on agent_runs using (workspace_id = current_setting('app.workspace_id', true));
drop policy if exists reports_tenant on reports;
create policy reports_tenant on reports using (workspace_id = current_setting('app.workspace_id', true));
drop policy if exists gp_tenant on guest_post_records;
create policy gp_tenant on guest_post_records using (workspace_id = current_setting('app.workspace_id', true));
drop policy if exists pr_tenant on pr_records;
create policy pr_tenant on pr_records using (workspace_id = current_setting('app.workspace_id', true));
drop policy if exists approvals_tenant on approvals;
create policy approvals_tenant on approvals using (workspace_id = current_setting('app.workspace_id', true));
drop policy if exists secrets_tenant on integration_secrets;
create policy secrets_tenant on integration_secrets using (workspace_id = current_setting('app.workspace_id', true));
drop policy if exists notifications_tenant on notifications;
create policy notifications_tenant on notifications using (workspace_id = current_setting('app.workspace_id', true));
drop policy if exists audit_logs_tenant on audit_logs;
create policy audit_logs_tenant on audit_logs using (workspace_id = current_setting('app.workspace_id', true));
