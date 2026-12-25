# Connecting SequenceSky to Your Existing Cloudflare + Supabase Accounts (Free Tier)

SequenceSky runs on your two existing accounts — **no Render required**:
- **Cloudflare Pages** (or GitHub Pages) — hosts the static frontend (`dist/`).
- **Cloudflare Worker** (`sequencesky-api`) — runs the multi-tenant API at the edge with Web Crypto (AES-256-GCM vault, SHA-256 approval payload hashing, HMAC webhooks) + SSRF blocking.
- **Supabase** — provides **Supabase Auth** (email verification, password recovery, session tokens) and **PostgreSQL** with 22 multi-tenant tables, constraints, indexes, and RLS defense-in-depth.

> **Security rule:** Never put `SUPABASE_SERVICE_ROLE_KEY`, `ENCRYPTION_KEY`, `WEBHOOK_SECRET`, or provider API keys in chat, Git, or `VITE_*` frontend variables. Put secrets ONLY in **Cloudflare Worker Encrypted Secrets**.

---

## Step 1 — Run the Supabase Multi-Tenant Migration

1. Open **Supabase Dashboard → SQL Editor → New query**.
2. Paste the entire contents of [`supabase/migrations/001_multitenant_os.sql`](../supabase/migrations/001_multitenant_os.sql) and click **Run**. (Idempotent & safe to re-run.)
3. Open **Supabase → Authentication → URL Configuration**:
   - **Site URL:** `https://mukhtar03.github.io/sequencesky-agentic-seo/` (or your Cloudflare Pages / custom domain)
   - **Redirect URLs:** add:
     - `https://mukhtar03.github.io/sequencesky-agentic-seo/*`
     - `https://sequencesky.com/*` (when attached)
4. Open **Supabase → Project Settings → API** and copy:
   - **Project URL** → `SUPABASE_URL` / `VITE_SUPABASE_URL`
   - **anon public key** → `SUPABASE_ANON_KEY` / `VITE_SUPABASE_ANON_KEY` *(safe for browser)*
   - **service_role key** (secret) → `SUPABASE_SERVICE_ROLE_KEY` *(Worker secret ONLY)*

---

## Step 2 — Deploy the Cloudflare Worker API (`sequencesky-api`)

1. Open **Cloudflare Dashboard → Workers & Pages → Create → Import a repository**.
2. Select `mukhtar03/sequencesky-agentic-seo`.
3. Set:
   - Project name: `sequencesky-api`
   - Deploy command: `npx wrangler deploy` (uses [`wrangler.toml`](../wrangler.toml))
4. Go to **sequencesky-api → Settings → Variables and Secrets** and add **Encrypted Secrets**:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY` *(server-side only!)*
   - `ENCRYPTION_KEY` *(random 32+ char string for AES-256-GCM BYOK vault)*
   - `WEBHOOK_SECRET` *(random 24+ char string)*
   - Optional plain var `ALLOWED_ORIGINS` = `https://mukhtar03.github.io,https://sequencesky.com`
5. Verify `/api/health`:
   ```
   https://sequencesky-api.<your-subdomain>.workers.dev/api/health
   ```
   Expect:
   ```json
   {
     "status": "ok",
     "service": "sequencesky-cloudflare-worker",
     "runtime": "cloudflare-workers",
     "database": "supabase-postgres",
     "persistent": true,
     "auth": "supabase-auth",
     "secretsConfigured": true
   }
   ```

---

## Step 3 — Configure Frontend Build Variables (Public Only)

Set these 3 **public** build-time variables on **GitHub Repo → Settings → Secrets and variables → Actions → Variables** (and on Cloudflare Pages if connected):
- `VITE_API_BASE_URL` = `https://sequencesky-api.<your-subdomain>.workers.dev`
- `VITE_SUPABASE_URL` = your Supabase Project URL
- `VITE_SUPABASE_ANON_KEY` = your Supabase **anon public** key (never service_role!)

Trigger the `Deploy to GitHub Pages` workflow (or Cloudflare Pages rebuild).

## Rollback Safety
- Previous MVP tag: `backup/v0.2-mvp-working` (`d9edff9`)
- Pre-Tasks-1–5 tag: `backup/v0.3-pre-tasks-1-5` (`0ab598a`)
