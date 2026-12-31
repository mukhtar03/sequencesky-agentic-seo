# SequenceSky Infrastructure Index

**Last audited:** 2026-12-31  
**Status:** Architecture audit complete — awaiting approval before creating/modifying any cloud resources.

This directory is the single source of truth for SequenceSky's company-wide cloud infrastructure across **Cloudflare** and **Supabase**. Every product is intentionally isolated so unrelated databases, Workers, secrets, domains, and deployments are never mixed.

## Products Covered

| Product | Status | Domain(s) | Change Policy |
|---|---|---|---|
| **SequenceSky Parent / Brand** | Active domain (DNS not yet auditable via MCP) | `sequencesky.com` | Read-only audit until Cloudflare Zone Read is granted |
| **Vouch** *(Widget Creation Platform)* | Incomplete / Live data exists in Supabase | `vouch.sequencesky.com` | **DO NOT MODIFY** — separate product; audit & document only |
| **SequenceSky Agentic SEO** | Active development (awaiting approved deployment) | TBD (e.g., `seo.sequencesky.com` / `app.sequencesky.com` when approved) | Target of next approved implementation phase |

## Document Map

| File | Purpose |
|---|---|
| [`cloudflare-inventory.md`](./cloudflare-inventory.md) | Audited Cloudflare account, missing MCP scopes, domains, Workers, Pages, storage, and target layout |
| [`supabase-inventory.md`](./supabase-inventory.md) | Audited Supabase organization, billing plan, active projects, existing tables, RLS, advisors, and target layout |
| [`database-schema.md`](./database-schema.md) | Existing table ownership audit + proposed `seo_`-prefixed schema groups for SequenceSky SEO |
| [`naming-conventions.md`](./naming-conventions.md) | Company-wide naming standard for Cloudflare, Supabase, tables, secrets, and future products |
| [`security-and-secrets.md`](./security-and-secrets.md) | Secret inventory (names only), least-privilege scopes, RLS policy standards, SSRF & change-control rules |
| [`cost-and-limits.md`](./cost-and-limits.md) | Official 2026 Cloudflare & Supabase free/paid limits, cost risks, upgrade triggers, and services to avoid |
| [`deployment-guide.md`](./deployment-guide.md) | Approved deployment sequence (dry-run ready; do not execute before sign-off) |

## Hard Rules

1. **No mixed products:** Vouch (`vouch.sequencesky.com`) and SequenceSky SEO stay strictly separated.
2. **No secrets in Git:** Only secret *names* appear in these documents.
3. **Approval required** before creating cloud projects, deleting resources, altering DNS, running destructive migrations, or incurring charges.
