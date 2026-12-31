# Deployment Guide — SequenceSky Agentic SEO

**Status:** Plan ready — **DO NOT EXECUTE** until architecture & permissions are approved.

## Prerequisites (Owner Actions)

1. **Approve** creating dedicated Supabase project `sequencesky-seo-prod` in organization `Sequencesky` (`wyxybzyyygbuczskmmdz`) — uses the remaining free active project slot (2 of 2).
2. **Reconnect Cloudflare** with minimum required scopes:
   - `workers-scripts.write` (or `workers-scripts.admin`)
   - `page.write`
   - `zone.read` (read-only audit of `sequencesky.com` and `vouch.sequencesky.com`)
   - *(Optional)* `billing:read` to confirm account plan via API.
3. Confirm whether to attach a custom subdomain (e.g., `seo.sequencesky.com` / `api.seo.sequencesky.com`) later — **initial deploy uses `*.pages.dev` and `*.workers.dev` with zero DNS changes**.

## Execution Sequence (After Approval)

1. **Audit Cloudflare** (read-only): inventory existing Workers, Pages, zones, and DNS for `sequencesky.com` and `vouch.sequencesky.com`, and update `cloudflare-inventory.md`.
2. **Create `sequencesky-seo-prod`** Supabase project (`eu-west-1`, Free tier). Leave `Sequencesky` (`caudkmdabkisfonlxqdc` / Vouch) completely untouched.
3. **Create & apply `seo_`-prefixed migrations** to `sequencesky-seo-prod` with `auth.uid()`-verified RLS policies on every customer-owned table.
4. **Verify RLS & tenant isolation** using two test accounts — confirm Tenant A cannot read/write Tenant B data.
5. **Update Worker & config**:
   - Update `wrangler.toml` with `sequencesky-seo-api-prod` (and `dev` env) + `[observability]` logs and traces enabled.
   - Update `worker/src/index.ts` table names to `seo_*` and add SSRF-safe server-side crawl + findings + evidence + event persistence.
6. **Configure Worker encrypted secrets** (never in Git or frontend):
   - `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ENCRYPTION_KEY`, `WEBHOOK_SECRET`.
   - Plain var `ALLOWED_ORIGINS` scoped strictly to the SEO frontend origins.
7. **Deploy Worker** (`sequencesky-seo-api-prod`) and verify `/api/health`.
8. **Build & deploy frontend** (`sequencesky-seo-web-prod`) with public `VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
9. **Configure Supabase Auth URLs** on `sequencesky-seo-prod` (Site URL + Redirect URLs for the Pages URL).
10. **Run live end-to-end verification**: signup, login, logout, session refresh persistence, project creation, real SSRF-safe crawl, findings & evidence persistence, action plan generation, approval decision, audit log, Worker logs, and browser console check.
