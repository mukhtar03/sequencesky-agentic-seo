# Connecting SequenceSky to Your Existing Cloudflare + Supabase Accounts (100% Free Tier)

You do **not** need Render or any extra platform. Everything runs cleanly on your two existing accounts:
- **Cloudflare Pages** — hosts the static frontend (`dist/`) with fast global CDN & `public/_headers`.
- **Cloudflare Worker** (`sequencesky-api`) — runs the backend API at the edge with zero sleep/cold starts using Web Crypto (PBKDF2, AES-256-GCM, HMAC) + SSRF protection.
- **Supabase** — PostgreSQL database + Row-Level Security (RLS) accessed over HTTPS via Supabase's built-in REST API (no raw TCP driver headaches!).

> **Security rule:** Never paste `SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SECRET`, `ENCRYPTION_KEY`, or API keys in chat or inside `VITE_*` frontend variables. Put secrets ONLY in Cloudflare Worker **Encrypted Secrets**.

---

## Step 1 — Set up Supabase Tables (1 minute)

1. Open your **Supabase Dashboard → SQL Editor → New query**.
2. Paste the entire contents of [`server/src/db/schema.sql`](../server/src/db/schema.sql) and click **Run**. (Safe to re-run.)
3. Open **Supabase → Project Settings → API** and copy:
   - **Project URL** → `SUPABASE_URL`
   - **service_role key** (secret) → `SUPABASE_SERVICE_ROLE_KEY`

---

## Step 2 — Deploy the Cloudflare Worker API (~2 minutes)

1. Open **Cloudflare Dashboard → Workers & Pages → Create → Import a repository**.
2. Select `mukhtar03/sequencesky-agentic-seo`.
3. Set:
   - Project name: `sequencesky-api`
   - Deploy command: `npx wrangler deploy` (uses [`wrangler.toml`](../wrangler.toml) automatically)
4. Go to **sequencesky-api → Settings → Variables and Secrets** and add **5 Encrypted Secrets**:
   - `SUPABASE_URL` — from Step 1
   - `SUPABASE_SERVICE_ROLE_KEY` — from Step 1
   - `SESSION_SECRET` — any random 32+ character string
   - `ENCRYPTION_KEY` — any random 32+ character string (encrypts customer BYOK keys with AES-256-GCM)
   - `WEBHOOK_SECRET` — any random 24+ character string
5. Open your Worker URL with `/api/health`:
   ```
   https://sequencesky-api.<your-subdomain>.workers.dev/api/health
   ```
   Confirm it returns:
   ```json
   {
     "status": "ok",
     "service": "sequencesky-cloudflare-worker",
     "runtime": "cloudflare-workers",
     "database": "supabase-postgres",
     "persistent": true,
     "secretsConfigured": true
   }
   ```

---

## Step 3 — Host the Frontend on Cloudflare Pages (optional — also stays live on GitHub Pages)

1. Open **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
2. Select `mukhtar03/sequencesky-agentic-seo`.
3. Build settings:
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. Environment variables (build-time, **public only**):
   - `VITE_API_BASE_URL` = `https://sequencesky-api.<your-subdomain>.workers.dev`
5. Click **Save and Deploy**. *(Also add `VITE_API_BASE_URL` under GitHub repo Settings → Actions → Variables if you keep using GitHub Pages.)*
6. When ready to attach **`sequencesky.com`**, open your Pages project → **Custom domains** → add `sequencesky.com` (and add `api.sequencesky.com` on the Worker if desired).

---

## Local Verification

```bash
npm run typecheck
npm test
npm run build
npm run build:worker
```

## Notes
- The older Node server under `server/` remains available if you ever self-host on Docker/VPS, and shares the exact same `server/src/db/schema.sql`.
- **Rollback frontend:** revert to backup tag `backup/v0.2-mvp-working` (`d9edff9`).
