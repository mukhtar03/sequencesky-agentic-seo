# Cloudflare Infrastructure Inventory

**Last audited:** 2026-12-31  
**Audit method:** Cloudflare MCP API (read-only)

## Account Overview

| Field | Value |
|---|---|
| Account Name | `Maazmohd111@gmail.com's Account` |
| Account ID | `d5755d841634eb85a8d6043ec00e808e` |
| Authenticated User | `maazmohd111@gmail.com` (`user:6b7c7ce5d1971a2a99263aa6bc01ddfa`) |
| Account Type | `standard` |
| Created On | `2026-12-06T16:29:59Z` |
| OAuth App Access Enabled | `true` |
| Two-Factor Enforcement | `false` |
| Subscription / Plan | **UNVERIFIED** — HTTP `403` (`billing:read` scope not granted) |

> **Important:** Zero existing Workers, Pages projects, zones, DNS records, KV namespaces, D1 databases, R2 buckets, or Queues could be verified via MCP because the current connection lacks read scopes. **Do not assume the account is empty.**

## Permissions Audit (Missing Scopes)

| API Endpoint Audited | HTTP Result | Scope(s) Required |
|---|---|---|
| `GET /accounts/{id}/subscriptions` | `403` | `billing:read` (optional; only needed to verify plan via API) |
| `GET /accounts/{id}/workers/scripts` | `403` | `workers-scripts.read` / `workers-scripts.write` / `workers-scripts.admin` |
| `GET /accounts/{id}/workers/subdomain` | `403` | `workers-scripts.read` / `workers-scripts.write` / `workers-scripts.admin` |
| `GET /accounts/{id}/pages/projects` | `403` | `page.read` / `page.write` |
| `GET /zones` | `403` | `zone.read` |
| `GET /accounts/{id}/storage/kv/namespaces` | `401` | `workers-kv-storage.read` *(not needed for SEO MVP)* |
| `GET /accounts/{id}/d1/database` | `401` | `d1.read` *(not needed for SEO MVP)* |
| `GET /accounts/{id}/r2/buckets` | `403` | `workers-r2.read` *(not needed for SEO MVP)* |
| `GET /accounts/{id}/queues` | `403` | `queues.read` *(not needed for SEO MVP)* |

### Minimum Scopes to Grant When Reconnecting Cloudflare
- `workers-scripts.write` (or `workers-scripts.admin`) — deploy & inspect Workers
- `page.write` — deploy & inspect Pages projects
- `zone.read` — audit `sequencesky.com` and `vouch.sequencesky.com` DNS/zones read-only (no DNS changes without explicit approval)

## Domains & Existing Products (Known from Owner)

| Product | Domain | Status | Notes |
|---|---|---|---|
| **SequenceSky (Parent)** | `sequencesky.com` | Existing (zone/DNS **UNVERIFIED** via MCP) | Company parent domain. Audit DNS after granting `zone.read`. |
| **Vouch** *(Widget Creation Platform)* | `vouch.sequencesky.com` | Incomplete — **DO NOT TOUCH** | Separate product from SEO. Preserve all DNS, Workers, Pages, secrets, and deployments. Audit only. |
| **SequenceSky Agentic SEO** | TBD (awaiting approval) | Not yet deployed on Cloudflare | Currently repo `wrangler.toml` references legacy name `sequencesky-api`; will rename to `sequencesky-seo-api-prod` / `sequencesky-seo-api-dev` upon approval. |

## Observed & Planned Resources for SequenceSky SEO

| Resource Name | Type | Env | Purpose | Secrets (Names Only) | Status |
|---|---|---|---|---|---|
| `sequencesky-agentic-seo` | Cloudflare Worker | `prod` | Secure API, SSRF-safe crawl, agent execution, BYOK vault (`wrangler.toml` aligned at `4010d1a`) | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ENCRYPTION_KEY`, `WEBHOOK_SECRET` | **DEPLOYED — `NEEDS_CONNECTION`** *(waiting for Worker secrets; screenshot confirmed live JSON response)* |
| `sequencesky-seo-web-prod` | Cloudflare Pages | `prod` | Vite SPA frontend (`dist/`) | Public build vars only (`VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) | **PLANNED** *(GitHub Pages currently live as interim static host)* |
| `sequencesky-seo-web-dev` | Cloudflare Pages | `dev` | Development / staging frontend | Public dev build vars only | **PLANNED** |
| `sequencesky-seo-api-dev` | Cloudflare Worker | `dev` | Development / staging API | Dev-scoped `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ENCRYPTION_KEY`, `WEBHOOK_SECRET` | **PLANNED** |

### Known Issues to Resolve in Cloudflare Dashboard
1. **Worker secrets pending:** Add the 5 encrypted secrets above to `sequencesky-agentic-seo → Settings → Variables and Secrets`, then redeploy.
2. **Custom domain typo:** Remove `seo.sequencesky.com.sequencesky.com` (fails Universal SSL) and add single-level `seo-api.sequencesky.com` for the Worker API (and `seo.sequencesky.com` for the Pages frontend).
3. **Git banner:** Reconnect GitHub to `sequencesky-agentic-seo` if prompted in **Settings → Builds**.

### Services Intentionally NOT Created (Unnecessary for MVP)
- **R2** — Not needed yet (audit results, evidence, and reports fit comfortably in Postgres).
- **D1** — Not needed (Supabase Postgres is the single database).
- **KV** — Not needed yet.
- **Queues / Workflows** — Not needed yet; add only when long-running multi-page crawls exceed single-Worker limits.
