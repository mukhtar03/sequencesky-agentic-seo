# Database Schema — SequenceSky Agentic SEO

**Last updated:** 2026-12-31  
**Target Supabase project:** `sequencesky-seo-prod` (dedicated SEO database, isolated from Vouch)  
**Table naming standard:** All SequenceSky SEO tables live in the `public` schema with the **`seo_`** prefix so they are immediately recognizable in logs, SQL, and dashboards without adding unnecessary PostgreSQL schemas.

## Existing Legacy Project (`Sequencesky` / `caudkmdabkisfonlxqdc`)

Do **not** apply SEO migrations to `caudkmdabkisfonlxqdc`. That project contains:
- **Vouch live tables (preserve untouched):** `public.reviews` (6 rows), `public.leads` (5 rows).
- **Empty early draft tables (leave untouched until separately reviewed):** `public.workspaces`, `public.workspace_members`, `public.publishers`, `public.approvals`.

## Target `seo_` Table Groups (for `sequencesky-seo-prod`)

All customer-owned tables will include `workspace_id` (foreign key to `seo_workspaces(id)`), `created_at`, indexes on `workspace_id`, and **Row Level Security (RLS)** enabled and enforced by verified `auth.uid()` membership.

### 1. Identity & Workspaces
- `seo_profiles` — user profile synced with `auth.users(id)` (`email`, `full_name`, `avatar_url`, `default_workspace_id`).
- `seo_workspaces` — tenant boundary (`individual`, `agency`, `corporation`, `plan_id`, `owner_user_id`).
- `seo_workspace_memberships` — 7-role RBAC (`owner`, `admin`, `manager`, `member`, `client_viewer`, `client_approver`, `billing_manager`).
- `seo_clients` — agency client accounts (with `private_agency_notes` redacted from client portal roles).
- `seo_client_assignments` — scopes members/client roles to specific clients.
- `seo_brands` — corporation/multi-brand grouping.
- `seo_teams` / `seo_team_memberships` — department teams.
- `seo_invitations` — hashed invite tokens with expiry & revocation.

### 2. Websites & Projects
- `seo_sites` — connected customer websites/domains.
- `seo_projects` — SEO projects linked to a site, client, brand, or team.

### 3. Crawling & Audits
- `seo_crawl_runs` — individual website crawl executions (target URL, SSRF validation status, status, page counts, timing).
- `seo_crawl_pages` — crawled page snapshots (URL, HTTP status, title, meta description, canonical, robots, headings count, word count, structured data flag, mobile signals).

### 4. Findings & Evidence
- `seo_findings` — technical SEO / content / AI-search findings linked to `crawl_run_id` and `project_id` (`severity`, `category`, `title`, `impact`, `status`).
- `seo_evidence` — verifiable source evidence attached to findings/reports/runs (`source_url`, `snippet`, `signal_type`, `verified_at`).

### 5. Agent Tasks & Events
- `seo_agent_runs` — customer-facing agent run state (`queued` → `planning` → `researching` → `waiting_approval` → `executing` → `verifying` → `completed` / `failed` / `cancelled`).
- `seo_workflow_events` — chronological real-time execution events for UI progress & auditability (never stores internal system prompts or private routing secrets).

### 6. Action Plans & Approvals
- `seo_action_plans` — prioritized, persisted SEO action plans generated from real findings.
- `seo_approvals` — version-bound approval records with SHA-256 `payload_hash`, `approval_tier`, `status`, `decided_by`, `decided_at`, `expires_at`.
- `seo_guest_post_records` — guest-post opportunities/orders (`wholesale_price` and `private_agency_notes` redacted from client portal roles).
- `seo_pr_records` — Digital PR campaigns, releases, media targets, and coverage.

### 7. Reports & Usage
- `seo_reports` — saved audit/SEO/executive reports referencing findings & evidence.
- `seo_usage_counters` — monthly (`YYYY-MM`) execution & report counters for plan enforcement.
- `seo_notifications` — in-app notifications.
- `seo_audit_logs` — immutable audit trail for important operations.
- `seo_idempotency_keys` — safe retries for mutating API endpoints.

### 8. Integrations
- `seo_integration_secrets` — AES-256-GCM encrypted per-workspace BYOK provider/OAuth credentials (`redacted_hint` only returned to UI; ciphertext decrypted strictly inside the Cloudflare Worker).

## Migration Discipline
- All schema changes are committed as numbered SQL files in `supabase/migrations/`.
- Existing [`supabase/migrations/001_multitenant_os.sql`](../../supabase/migrations/001_multitenant_os.sql) will be refactored/replaced with a clean `001_seo_core_schema.sql` using the `seo_` prefix and `auth.uid()`-verified RLS policies **only after** architecture approval.
