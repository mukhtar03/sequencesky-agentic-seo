# SequenceSky Naming Conventions

**Last updated:** 2026-12-31

Every SequenceSky product must follow this naming standard so resources are immediately recognizable, isolated, and easy to manage across Cloudflare, Supabase, and GitHub.

## Pattern

```text
sequencesky-<product>-<component>-<env>
```

- `<product>`: short lowercase product slug (`seo`, `vouch`, future products).
- `<component>`: `web`, `api`, `worker`, `db`, `bucket`, `queue`, etc.
- `<env>`: `prod` or `dev`.

## Cloudflare Naming Standard

| Product | Frontend (Pages) | API (Worker) | Environment |
|---|---|---|---|
| **SequenceSky SEO** | `sequencesky-seo-web-prod` | `sequencesky-seo-api-prod` | `prod` |
| **SequenceSky SEO** | `sequencesky-seo-web-dev` | `sequencesky-seo-api-dev` | `dev` |
| **Vouch** *(do not rename existing resources without separate approval)* | Preserve existing | Preserve existing | `prod` / `dev` |
| **Future product `<x>`** | `sequencesky-<x>-web-prod` | `sequencesky-<x>-api-prod` | `prod` |

### Rules
- One Pages project and one Worker per product per environment.
- Never share Worker secrets, API routes, or CORS origins across unrelated products.
- Keep `ALLOWED_ORIGINS` strictly scoped to that product's own frontend origins.

## Supabase Naming Standard

| Product | Production Project | Development Project | Table Prefix |
|---|---|---|---|
| **SequenceSky SEO** | `sequencesky-seo-prod` | `sequencesky-seo-dev` *(or local CLI until upgrading)* | `seo_` |
| **Vouch** *(existing `Sequencesky` project)* | Preserve existing (`caudkmdabkisfonlxqdc`) | Future dedicated project | Preserve existing (`reviews`, `leads`, etc.) |
| **Future product `<x>`** | `sequencesky-<x>-prod` | `sequencesky-<x>-dev` | `<x>_` |

### Rules
- One dedicated Supabase project per independent product wherever plan limits permit.
- Never mix unrelated product tables in a single shared database.
- Inside a product database, use the product prefix (`seo_`) on all tables in `public`. Do **not** create unnecessary extra PostgreSQL schemas.

## Secrets & Environment Variable Naming

- Frontend public variables: `VITE_*` only (never private keys).
- Worker server-side secrets: stored as encrypted Cloudflare Worker secrets, **unique per product and per environment**.
- Never reuse `ENCRYPTION_KEY`, `WEBHOOK_SECRET`, or `SUPABASE_SERVICE_ROLE_KEY` across `dev` and `prod` or across products.
