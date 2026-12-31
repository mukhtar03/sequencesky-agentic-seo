# Supabase Infrastructure Inventory

**Last audited:** 2026-12-31  
**Audit method:** Supabase MCP (read-only SQL & management API)

## Organization Overview

| Field | Value |
|---|---|
| Organization Name | `Sequencesky` |
| Organization ID / Slug | `wyxybzyyygbuczskmmdz` |
| Plan / Tier | **Free** (`tier_free`) |
| Active Project Limit (Free) | **2 active projects** (paused projects do not count) |
| Active Projects Currently Used | **1 of 2** |
| Paused Projects | **0** |
| Free Active Project Slots Remaining | **1 slot** |

## Existing Projects

### Project 1: `Sequencesky` (`caudkmdabkisfonlxqdc`)

| Field | Value |
|---|---|
| Project Ref / ID | `caudkmdabkisfonlxqdc` |
| Region | `eu-west-1` |
| Status | `ACTIVE_HEALTHY` |
| Created At | `2026-12-17T13:21:33Z` |
| Postgres Version | `17.12.0.009` (GA) |
| API URL | `https://caudkmdabkisfonlxqdc.supabase.co` |
| Publishable Key | Active (`sb_publishable_...`, legacy `anon` JWT also active) |
| Total Database Size | **11 MB** *(of 500 MB Free limit)* |
| Storage Buckets | `0` |
| Edge Functions | `0` |
| Applied Migrations Recorded | `0` |
| Auth Users Count | `1` (email confirmed, has signed in) |
| Public Triggers | `0` |
| Schemas Present | `auth`, `extensions`, `graphql`, `graphql_public`, `public`, `realtime`, `storage`, `vault` |

#### Existing `public` Tables in `Sequencesky` (`caudkmdabkisfonlxqdc`)

| Table | Rows | Size | RLS Enabled | Likely Product Owner | Foreign Keys | Notes |
|---|---|---|---|---|---|---|
| `public.reviews` | **6** | 32 kB | `true` | **Vouch** (`vouch.sequencesky.com`) | None | **LIVE DATA — DO NOT TOUCH.** Public `SELECT` on `approved = true`; `anon` `INSERT`. |
| `public.leads` | **5** | 32 kB | `true` | **Vouch** (`vouch.sequencesky.com`) | None | **LIVE DATA — DO NOT TOUCH.** All 5 rows have `source = 'claim-modal (STARTER FREE ($0))'`; default `'vouchsky-claim-modal'`. |
| `public.workspaces` | 0 | 16 kB | `true` | Early SEO draft *(UUID schema)* | Referenced by `workspace_members`, `publishers`, `approvals` | Conflicts with `001_multitenant_os.sql` (`id uuid` vs `id text`). |
| `public.workspace_members` | 0 | 24 kB | `true` | Early SEO draft | FK → `workspaces(id)`, `auth.users(id)` | Roles: `owner`, `operator`, `reviewer`. |
| `public.publishers` | 0 | 24 kB | `true` | Early SEO draft (link-building) | FK → `workspaces(id)` | Unique `(workspace_id, domain)`. |
| `public.approvals` | 0 | 16 kB | `true` | Early SEO draft | FK → `workspaces(id)`, `publishers(id)`, `auth.users(id)` | Conflicts with `001_multitenant_os.sql` (`id uuid` vs `id text`). |

#### Existing Functions in `public`

| Function | Arguments | Security | Notes |
|---|---|---|---|
| `public.is_workspace_member` | `ws_id uuid` | `SECURITY DEFINER` | Used by RLS policies on `workspaces`, `workspace_members`, `publishers`, `approvals`. |

#### Supabase Security Advisor Findings (on `caudkmdabkisfonlxqdc`)

| Level | Lint | Target | Remediation |
|---|---|---|---|
| `WARN` | `function_search_path_mutable` | `public.is_workspace_member` | Pin `SET search_path = ''` (if/when remediated by owner) |
| `WARN` | `anon_security_definer_function_executable` | `public.is_workspace_member(uuid)` | Revoke `EXECUTE` from `anon` |
| `WARN` | `authenticated_security_definer_function_executable` | `public.is_workspace_member(uuid)` | Keep only if required by RLS; evaluate `SECURITY INVOKER` |
| `WARN` | `auth_leaked_password_protection` | Supabase Auth | Enable HaveIBeenPwned leaked-password check (note: may require Pro plan depending on Supabase policy) |

*Note: Per change-control rules, do not modify `caudkmdabkisfonlxqdc` until approved — it holds Vouch live data.*

## Dedicated SequenceSky SEO Project (CREATED & VERIFIED)

### Project 2: `sequencesky-seo-prod` (`xrnsgwxqoucprahlnijt`)

| Field | Value |
|---|---|
| Project Ref / ID | `xrnsgwxqoucprahlnijt` |
| Region | `eu-west-1` |
| Status | `ACTIVE_HEALTHY` |
| Cost | `$0/month` (Free tier — slot **2 of 2**) |
| API URL | `https://xrnsgwxqoucprahlnijt.supabase.co` |
| Publishable Key | Active (`sb_publishable_...`, legacy `anon` JWT also active) |
| Applied Migration | `001_seo_core_schema` (**27 `seo_*` tables**, RLS enabled on all 27) |
| Cross-Tenant RLS Test | **PASSED** (`own=1, cross=0, secrets=0, anon=0`, rolled back cleanly) |
| Security Advisor | `0` mutable `search_path`, `0` `anon` SECURITY DEFINER warnings; `seo_integration_secrets` is deny-all (`service_role` only) |

### Development Project: `sequencesky-seo-dev`
- **Deferred** on Free plan (3rd active project would require Pro `$25/mo`). Use local Supabase CLI for dev until upgrading.
