-- SequenceSky Agentic SEO — Core Multi-Tenant Schema (Migration 001)
-- Target project: sequencesky-seo-prod (DEDICATED SEO database; isolated from Vouch)
-- Table prefix: seo_ on all product tables in public schema.
-- Covers: Identity & workspaces, sites & projects, crawl runs/pages, findings & evidence,
-- agent runs & workflow events, action plans & version-bound approvals, reports, usage,
-- notifications, audit logs, idempotency, and encrypted integration secrets.

-- 1. Identity & Workspaces
create table if not exists public.seo_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  full_name text not null default '',
  avatar_url text,
  email_verified boolean not null default false,
  default_workspace_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.seo_workspaces (
  id text primary key,
  name text not null,
  type text not null check (type in ('individual', 'agency', 'corporation')) default 'individual',
  plan_id text not null check (plan_id in ('starter', 'solo', 'agency', 'agency_pro')) default 'starter',
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  settings_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.seo_workspace_memberships (
  id text primary key,
  workspace_id text not null references public.seo_workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  role text not null check (role in (
    'owner', 'admin', 'manager', 'member',
    'client_viewer', 'client_approver', 'billing_manager'
  )),
  department text not null default '',
  approval_budget_limit numeric(12,2),
  status text not null check (status in ('active', 'revoked')) default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, user_id)
);

create table if not exists public.seo_clients (
  id text primary key,
  workspace_id text not null references public.seo_workspaces(id) on delete cascade,
  name text not null,
  industry text not null default '',
  status text not null check (status in ('active', 'paused', 'archived')) default 'active',
  portal_enabled boolean not null default false,
  private_agency_notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.seo_client_assignments (
  id text primary key,
  workspace_id text not null references public.seo_workspaces(id) on delete cascade,
  client_id text not null references public.seo_clients(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('manager', 'member', 'client_viewer', 'client_approver')),
  created_at timestamptz not null default now(),
  unique (workspace_id, client_id, user_id)
);

create table if not exists public.seo_brands (
  id text primary key,
  workspace_id text not null references public.seo_workspaces(id) on delete cascade,
  name text not null,
  description text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.seo_teams (
  id text primary key,
  workspace_id text not null references public.seo_workspaces(id) on delete cascade,
  name text not null,
  department text not null default 'General',
  brand_id text references public.seo_brands(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.seo_team_memberships (
  id text primary key,
  workspace_id text not null references public.seo_workspaces(id) on delete cascade,
  team_id text not null references public.seo_teams(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member',
  created_at timestamptz not null default now(),
  unique (team_id, user_id)
);

create table if not exists public.seo_invitations (
  id text primary key,
  workspace_id text not null references public.seo_workspaces(id) on delete cascade,
  email text not null,
  role text not null check (role in (
    'admin', 'manager', 'member',
    'client_viewer', 'client_approver', 'billing_manager'
  )),
  client_id text references public.seo_clients(id) on delete cascade,
  team_id text references public.seo_teams(id) on delete set null,
  token_hash text not null unique,
  invited_by uuid not null references auth.users(id) on delete cascade,
  status text not null check (status in ('pending', 'accepted', 'revoked', 'expired')) default 'pending',
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- 2. Websites & Projects
create table if not exists public.seo_sites (
  id text primary key,
  workspace_id text not null references public.seo_workspaces(id) on delete cascade,
  client_id text references public.seo_clients(id) on delete set null,
  brand_id text references public.seo_brands(id) on delete set null,
  team_id text references public.seo_teams(id) on delete set null,
  name text not null,
  url text not null,
  niche text not null default '',
  status text not null default 'active',
  created_at timestamptz not null default now()
);

create table if not exists public.seo_projects (
  id text primary key,
  workspace_id text not null references public.seo_workspaces(id) on delete cascade,
  site_id text references public.seo_sites(id) on delete set null,
  client_id text references public.seo_clients(id) on delete set null,
  brand_id text references public.seo_brands(id) on delete set null,
  team_id text references public.seo_teams(id) on delete set null,
  name text not null,
  url text not null,
  niche text not null default '',
  scope_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 3. Crawling & Audits
create table if not exists public.seo_crawl_runs (
  id text primary key,
  workspace_id text not null references public.seo_workspaces(id) on delete cascade,
  project_id text references public.seo_projects(id) on delete cascade,
  site_id text references public.seo_sites(id) on delete set null,
  target_url text not null,
  status text not null check (status in ('queued', 'running', 'completed', 'warning', 'failed')) default 'queued',
  pages_crawled integer not null default 0,
  findings_count integer not null default 0,
  summary text not null default '',
  error_message text,
  started_by uuid not null references auth.users(id) on delete cascade,
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.seo_crawl_pages (
  id text primary key,
  workspace_id text not null references public.seo_workspaces(id) on delete cascade,
  crawl_run_id text not null references public.seo_crawl_runs(id) on delete cascade,
  url text not null,
  http_status integer,
  content_type text not null default '',
  title text not null default '',
  meta_description text not null default '',
  canonical_url text not null default '',
  robots_meta text not null default '',
  h1_count integer not null default 0,
  h2_count integer not null default 0,
  word_count integer not null default 0,
  img_count integer not null default 0,
  img_missing_alt_count integer not null default 0,
  has_structured_data boolean not null default false,
  has_viewport_meta boolean not null default false,
  internal_links_count integer not null default 0,
  external_links_count integer not null default 0,
  signals_json jsonb not null default '{}'::jsonb,
  crawled_at timestamptz not null default now()
);

-- 4. Agent Tasks & Events
create table if not exists public.seo_agent_runs (
  id text primary key,
  workspace_id text not null references public.seo_workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  client_id text references public.seo_clients(id) on delete set null,
  brand_id text references public.seo_brands(id) on delete set null,
  site_id text references public.seo_sites(id) on delete set null,
  project_id text references public.seo_projects(id) on delete set null,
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

create table if not exists public.seo_workflow_events (
  id text primary key,
  workspace_id text not null references public.seo_workspaces(id) on delete cascade,
  run_id text not null,
  client_id text,
  department text not null default 'orchestrator',
  type text not null,
  message text not null,
  timestamp timestamptz not null default now()
);

-- 5. Findings & Evidence
create table if not exists public.seo_findings (
  id text primary key,
  workspace_id text not null references public.seo_workspaces(id) on delete cascade,
  project_id text references public.seo_projects(id) on delete cascade,
  crawl_run_id text references public.seo_crawl_runs(id) on delete set null,
  agent_run_id text references public.seo_agent_runs(id) on delete set null,
  category text not null default 'technical_seo',
  severity text not null check (severity in ('critical', 'high', 'medium', 'low', 'info')) default 'medium',
  title text not null,
  description text not null default '',
  recommendation text not null default '',
  affected_url text not null default '',
  status text not null check (status in ('open', 'in_progress', 'resolved', 'ignored')) default 'open',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.seo_evidence (
  id text primary key,
  workspace_id text not null references public.seo_workspaces(id) on delete cascade,
  project_id text references public.seo_projects(id) on delete cascade,
  crawl_run_id text references public.seo_crawl_runs(id) on delete set null,
  finding_id text references public.seo_findings(id) on delete cascade,
  agent_run_id text references public.seo_agent_runs(id) on delete set null,
  source_url text not null default '',
  signal_type text not null default 'html_signal',
  snippet text not null default '',
  metadata_json jsonb not null default '{}'::jsonb,
  verified_at timestamptz not null default now()
);

-- 6. Action Plans, Approvals & Outreach Records
create table if not exists public.seo_action_plans (
  id text primary key,
  workspace_id text not null references public.seo_workspaces(id) on delete cascade,
  project_id text references public.seo_projects(id) on delete cascade,
  crawl_run_id text references public.seo_crawl_runs(id) on delete set null,
  title text not null,
  summary text not null default '',
  items_json jsonb not null default '[]'::jsonb,
  status text not null check (status in ('draft', 'active', 'awaiting_approval', 'completed', 'archived')) default 'draft',
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.seo_guest_post_records (
  id text primary key,
  workspace_id text not null references public.seo_workspaces(id) on delete cascade,
  client_id text references public.seo_clients(id) on delete set null,
  brand_id text references public.seo_brands(id) on delete set null,
  site_id text references public.seo_sites(id) on delete set null,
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
  wholesale_price numeric(12,2),
  private_agency_notes text not null default '',
  currency text not null default 'USD',
  link_attribute text not null check (link_attribute in ('unknown', 'dofollow', 'nofollow', 'sponsored', 'ugc')) default 'unknown',
  live_url text,
  status text not null default 'discovered',
  evidence_json jsonb not null default '[]'::jsonb,
  timeline_json jsonb not null default '[]'::jsonb,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.seo_pr_records (
  id text primary key,
  workspace_id text not null references public.seo_workspaces(id) on delete cascade,
  client_id text references public.seo_clients(id) on delete set null,
  brand_id text references public.seo_brands(id) on delete set null,
  site_id text references public.seo_sites(id) on delete set null,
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
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.seo_approvals (
  id text primary key,
  workspace_id text not null references public.seo_workspaces(id) on delete cascade,
  client_id text references public.seo_clients(id) on delete set null,
  brand_id text references public.seo_brands(id) on delete set null,
  site_id text references public.seo_sites(id) on delete set null,
  agent_run_id text references public.seo_agent_runs(id) on delete set null,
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
  decided_by uuid references auth.users(id) on delete set null,
  decision_note text,
  decided_at timestamptz,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 7. Reports, Usage, Notifications, Audit Logs & Idempotency
create table if not exists public.seo_reports (
  id text primary key,
  workspace_id text not null references public.seo_workspaces(id) on delete cascade,
  client_id text references public.seo_clients(id) on delete set null,
  brand_id text references public.seo_brands(id) on delete set null,
  site_id text references public.seo_sites(id) on delete set null,
  team_id text references public.seo_teams(id) on delete set null,
  department text not null default 'technical-seo',
  agent_run_id text references public.seo_agent_runs(id) on delete set null,
  report_type text not null check (report_type in (
    'site_audit', 'technical_seo', 'search_intelligence', 'content_analysis',
    'ai_search_visibility', 'guest_post', 'digital_pr', 'campaign', 'executive'
  )),
  title text not null,
  summary text not null default '',
  findings_json jsonb not null default '[]'::jsonb,
  evidence_json jsonb not null default '[]'::jsonb,
  recommendations_json jsonb not null default '[]'::jsonb,
  source_status text not null default 'LIVE',
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.seo_usage_counters (
  id text primary key,
  workspace_id text not null references public.seo_workspaces(id) on delete cascade,
  period text not null,
  agent_runs_count integer not null default 0,
  reports_count integer not null default 0,
  updated_at timestamptz not null default now(),
  unique (workspace_id, period)
);

create table if not exists public.seo_notifications (
  id text primary key,
  workspace_id text not null references public.seo_workspaces(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  type text not null,
  title text not null,
  body text not null default '',
  link text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.seo_audit_logs (
  id text primary key,
  workspace_id text not null references public.seo_workspaces(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  actor_label text not null,
  action text not null,
  entity_type text not null,
  entity_id text not null default '',
  detail text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.seo_idempotency_keys (
  id text primary key,
  workspace_id text not null references public.seo_workspaces(id) on delete cascade,
  scope text not null,
  idem_key text not null,
  response_json jsonb not null,
  created_at timestamptz not null default now(),
  unique (workspace_id, scope, idem_key)
);

-- 8. Encrypted Integrations Vault (server-side service_role only)
create table if not exists public.seo_integration_secrets (
  id text primary key,
  workspace_id text not null references public.seo_workspaces(id) on delete cascade,
  provider text not null,
  encrypted_value text not null,
  redacted_hint text not null,
  updated_at timestamptz not null default now(),
  unique (workspace_id, provider)
);

-- Indexes
create index if not exists idx_seo_memberships_user on public.seo_workspace_memberships(user_id);
create index if not exists idx_seo_memberships_ws on public.seo_workspace_memberships(workspace_id);
create index if not exists idx_seo_clients_ws on public.seo_clients(workspace_id);
create index if not exists idx_seo_client_assign_user on public.seo_client_assignments(workspace_id, user_id);
create index if not exists idx_seo_brands_ws on public.seo_brands(workspace_id);
create index if not exists idx_seo_teams_ws on public.seo_teams(workspace_id);
create index if not exists idx_seo_sites_ws on public.seo_sites(workspace_id);
create index if not exists idx_seo_projects_ws on public.seo_projects(workspace_id);
create index if not exists idx_seo_crawl_runs_ws on public.seo_crawl_runs(workspace_id, started_at desc);
create index if not exists idx_seo_crawl_pages_run on public.seo_crawl_pages(crawl_run_id);
create index if not exists idx_seo_findings_ws on public.seo_findings(workspace_id, severity, created_at desc);
create index if not exists idx_seo_evidence_ws on public.seo_evidence(workspace_id, verified_at desc);
create index if not exists idx_seo_agent_runs_ws on public.seo_agent_runs(workspace_id, started_at desc);
create index if not exists idx_seo_workflow_events_ws on public.seo_workflow_events(workspace_id, timestamp desc);
create index if not exists idx_seo_action_plans_ws on public.seo_action_plans(workspace_id, created_at desc);
create index if not exists idx_seo_reports_ws on public.seo_reports(workspace_id, created_at desc);
create index if not exists idx_seo_gp_ws on public.seo_guest_post_records(workspace_id, updated_at desc);
create index if not exists idx_seo_pr_ws on public.seo_pr_records(workspace_id, updated_at desc);
create index if not exists idx_seo_approvals_ws on public.seo_approvals(workspace_id, status, updated_at desc);
create index if not exists idx_seo_notifications_ws on public.seo_notifications(workspace_id, created_at desc);
create index if not exists idx_seo_audit_logs_ws on public.seo_audit_logs(workspace_id, created_at desc);

-- Hardened membership helper for RLS (pinned search_path, no anon execution)
create or replace function public.seo_is_workspace_member(ws_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.seo_workspace_memberships m
    where m.workspace_id = ws_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
  );
$$;

revoke all on function public.seo_is_workspace_member(text) from public, anon;
grant execute on function public.seo_is_workspace_member(text) to authenticated, service_role;

-- Enable RLS on every single seo_* table
alter table public.seo_profiles enable row level security;
alter table public.seo_workspaces enable row level security;
alter table public.seo_workspace_memberships enable row level security;
alter table public.seo_clients enable row level security;
alter table public.seo_client_assignments enable row level security;
alter table public.seo_brands enable row level security;
alter table public.seo_teams enable row level security;
alter table public.seo_team_memberships enable row level security;
alter table public.seo_invitations enable row level security;
alter table public.seo_sites enable row level security;
alter table public.seo_projects enable row level security;
alter table public.seo_crawl_runs enable row level security;
alter table public.seo_crawl_pages enable row level security;
alter table public.seo_findings enable row level security;
alter table public.seo_evidence enable row level security;
alter table public.seo_agent_runs enable row level security;
alter table public.seo_workflow_events enable row level security;
alter table public.seo_action_plans enable row level security;
alter table public.seo_guest_post_records enable row level security;
alter table public.seo_pr_records enable row level security;
alter table public.seo_approvals enable row level security;
alter table public.seo_reports enable row level security;
alter table public.seo_usage_counters enable row level security;
alter table public.seo_notifications enable row level security;
alter table public.seo_audit_logs enable row level security;
alter table public.seo_idempotency_keys enable row level security;
alter table public.seo_integration_secrets enable row level security;

-- Self-profile RLS
drop policy if exists seo_profiles_self_select on public.seo_profiles;
create policy seo_profiles_self_select on public.seo_profiles for select to authenticated using (id = (select auth.uid()));
drop policy if exists seo_profiles_self_update on public.seo_profiles;
create policy seo_profiles_self_update on public.seo_profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Workspace & membership RLS
drop policy if exists seo_workspaces_select on public.seo_workspaces;
create policy seo_workspaces_select on public.seo_workspaces for select to authenticated using (owner_user_id = (select auth.uid()) or public.seo_is_workspace_member(id));
drop policy if exists seo_workspaces_insert on public.seo_workspaces;
create policy seo_workspaces_insert on public.seo_workspaces for insert to authenticated with check (owner_user_id = (select auth.uid()));

drop policy if exists seo_memberships_select on public.seo_workspace_memberships;
create policy seo_memberships_select on public.seo_workspace_memberships for select to authenticated using (user_id = (select auth.uid()) or public.seo_is_workspace_member(workspace_id));

-- Tenant-scoped RLS policies on customer-owned tables (SELECT/INSERT/UPDATE/DELETE guarded by active workspace membership)
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'seo_clients',
    'seo_client_assignments',
    'seo_brands',
    'seo_teams',
    'seo_team_memberships',
    'seo_invitations',
    'seo_sites',
    'seo_projects',
    'seo_crawl_runs',
    'seo_crawl_pages',
    'seo_findings',
    'seo_evidence',
    'seo_agent_runs',
    'seo_workflow_events',
    'seo_action_plans',
    'seo_guest_post_records',
    'seo_pr_records',
    'seo_approvals',
    'seo_reports',
    'seo_usage_counters',
    'seo_notifications',
    'seo_audit_logs',
    'seo_idempotency_keys'
  ] loop
    execute format('drop policy if exists %I_tenant_isolation on public.%I', tbl, tbl);
    execute format(
      'create policy %I_tenant_isolation on public.%I for all to authenticated using (public.seo_is_workspace_member(workspace_id)) with check (public.seo_is_workspace_member(workspace_id))',
      tbl,
      tbl
    );
  end loop;
end $$;

-- NOTE: public.seo_integration_secrets intentionally has NO authenticated/anon policies (deny-all).
-- Only the Cloudflare Worker using SUPABASE_SERVICE_ROLE_KEY may access encrypted integration secrets.
