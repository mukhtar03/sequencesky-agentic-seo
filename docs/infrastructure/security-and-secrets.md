# Security, Secrets & Change Control

**Last updated:** 2026-12-31

> **Rule:** Never place real API keys, tokens, database passwords, or service-role keys in Git, chat, screenshots, or documentation. Only **variable names** are listed here.

## Environment Variables & Secrets (Names Only)

### SequenceSky SEO Frontend (`sequencesky-seo-web-{prod|dev}` — Public Build Vars Only)

| Variable Name | Visibility | Purpose |
|---|---|---|
| `VITE_API_BASE_URL` | Public | Base URL of `sequencesky-seo-api-{prod|dev}` Worker |
| `VITE_SUPABASE_URL` | Public | Supabase project API URL (`sequencesky-seo-{prod|dev}`) |
| `VITE_SUPABASE_ANON_KEY` | Public | Supabase publishable/anon key (safe only with strict RLS) |

### SequenceSky SEO Worker (`sequencesky-seo-api-{prod|dev}` — Encrypted Secrets)

| Secret / Var Name | Type | Purpose |
|---|---|---|
| `SUPABASE_URL` | Plain var or Secret | Supabase project API URL |
| `SUPABASE_ANON_KEY` | Plain var or Secret | Public key used when calling `/auth/v1/user` |
| `SUPABASE_SERVICE_ROLE_KEY` | **Encrypted Secret** | Server-side DB access after Worker verifies JWT & workspace RBAC. **NEVER expose in frontend.** |
| `ENCRYPTION_KEY` | **Encrypted Secret** | 32+ char master key for AES-256-GCM BYOK integration secret vault (unique per env) |
| `WEBHOOK_SECRET` | **Encrypted Secret** | 24+ char HMAC-SHA256 secret for webhook verification (unique per env) |
| `ALLOWED_ORIGINS` | Plain var | Comma-separated exact frontend origins allowed by CORS |

## Mandatory Security Controls

1. **Tenant Isolation & RLS:** Every customer-owned `seo_*` table has RLS enabled with policies tied to verified `auth.uid()` membership in `seo_workspace_memberships`. Test cross-tenant isolation explicitly before declaring live.
2. **RBAC Enforcement:** Worker resolves active workspace membership from DB — never trusts browser-supplied `X-Workspace-Id` without verifying active membership. Redacts `wholesale_price` and `private_agency_notes` from client-portal roles.
3. **SSRF Protection:** All customer-supplied crawl URLs must pass [`validateSafePublicUrl`](../../worker/src/security.ts) (blocks `localhost`, `.local`, `.internal`, RFC1918/private IPv4, link-local `169.254.*`, and private IPv6, allowing only `http:`/`https:`). Also limit redirects, response byte size, and crawl timeouts.
4. **Untrusted Content Handling:** Crawled HTML/text is untrusted input — never execute crawled scripts, sanitize rendered text, and clearly delimit crawled content before passing to any AI model.
5. **Private AI & Agent Architecture:** Never expose internal system prompts, private tool-routing logic, or provider selection credentials to the frontend. Customers see agents, tasks, progress events, evidence, approvals, and results.
6. **Approval Gate:** External actions (publishing, outreach, PR sends, repo PRs) require an explicit version-bound customer approval (`payload_hash` checked).
7. **Audit Logging:** All auth-sensitive, workspace, approval, integration, and execution mutations write to `seo_audit_logs`.
8. **Environment Separation:** `dev` and `prod` use distinct Supabase keys, `ENCRYPTION_KEY`, and `WEBHOOK_SECRET`.

## Change-Control Rules

- Use versioned SQL migrations — never hand-edit production tables.
- Back up / export existing data before any risky migration.
- Do not modify Vouch (`vouch.sequencesky.com`) or its tables (`public.reviews`, `public.leads`).
- Do not delete projects, change DNS, or incur charges without explicit owner approval.
