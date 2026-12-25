# Connecting the SequenceSky Backend (Zero-Budget Deployment Guide)

GitHub Pages hosts the static frontend (`dist/`), which works immediately in browser-first mode without any server. To enable shared workspaces, authentication, encrypted BYOK secrets, server-side crawls, and live OAuth connectors, deploy `server/`.

## 1. Recommended Free-Tier Stack
- **Database:** Supabase free-tier Postgres (apply `server/src/db/schema.sql` with Row-Level Security tenant isolation).
- **API Server:** Render Free Web Service, Fly.io free allowance, or any Node.js 22 container running `server/src/index.ts`.
- **Frontend:** Keep GitHub Pages (or move to Cloudflare Pages with `public/_headers`).

## 2. Environment Variables
Set these in your backend host dashboard (never in `VITE_*` frontend variables):
- `SESSION_SECRET` — generate with `openssl rand -hex 32`
- `ENCRYPTION_KEY` — generate with `openssl rand -hex 32` (AES-256-GCM secret vault)
- `WEBHOOK_SECRET` — generate with `openssl rand -hex 24`
- `ALLOWED_ORIGINS` — `https://mukhtar03.github.io` (or `https://sequencesky.com`)
- `DATABASE_URL` — Supabase Postgres connection string
- Optional provider/OAuth keys listed in `.env.example`.

## 3. Database Migration
```bash
psql "$DATABASE_URL" -f server/src/db/schema.sql
```

## 4. Local Run & Health Check
```bash
node --experimental-strip-types server/src/index.ts
curl http://localhost:8787/api/health
# Expect: {"status":"ok","service":"sequencesky-api","timestamp":"..."}
```

## 5. Connecting Frontend to Deployed API
Set `VITE_API_BASE_URL=https://your-api-host.example` in your frontend build environment (GitHub Actions secret/variable or Cloudflare Pages environment variable) and rebuild.

## 6. OAuth Callback URLs
Configure these redirect URIs once you create OAuth apps:
- Google (GSC/GA4/Gmail): `https://your-api-host.example/api/oauth/google/callback`
- GitHub PR Adapter: `https://your-api-host.example/api/oauth/github/callback`

## 7. Security, Rotation & Rollback
- **Disconnect / revoke:** `DELETE /api/integrations/:provider` removes the encrypted secret immediately from the tenant vault.
- **Rotate keys:** Re-save encrypted secrets with the new `ENCRYPTION_KEY` before removing the old key.
- **Rollback frontend:** Revert to the verified backup tag `backup/v0.2-mvp-working` (`d9edff9`).
