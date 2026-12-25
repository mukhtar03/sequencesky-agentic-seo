# Connecting SequenceSky to Your Existing Supabase Account (Free Tier)

The frontend is live on GitHub Pages and works immediately in browser-first mode. Follow these 3 quick steps to connect your **existing Supabase project** and make login, projects, campaigns, approvals, and encrypted API keys persistent forever.

> **Security rule:** Never paste `DATABASE_URL` or secret keys in chat or inside `VITE_*` variables.

---

## Step 1 — Create Tables & RLS in Supabase (1 minute)

1. Open your **Supabase Dashboard** → **SQL Editor** → **New query**.
2. Copy and paste the full contents of [`server/src/db/schema.sql`](../server/src/db/schema.sql).
3. Click **Run**. (It is safe to run multiple times.)
4. Go to **Project Settings → Database → Connection string → URI** (pick **Session pooler** or **Transaction pooler**, IPv4-compatible) and copy your `DATABASE_URL`. Replace `[YOUR-PASSWORD]` with your database password.

---

## Step 2 — Deploy the Backend API on Render (Free Tier, ~2 minutes)

This repo includes [`render.yaml`](../render.yaml) ready for 1-click deployment:

1. Sign in at https://render.com (free) and click **New → Blueprint**.
2. Select `mukhtar03/sequencesky-agentic-seo`.
3. Render automatically generates strong random `SESSION_SECRET`, `ENCRYPTION_KEY`, and `WEBHOOK_SECRET` values.
4. When prompted for **`DATABASE_URL`**, paste your Supabase connection string from Step 1.
5. Click **Apply**.
6. Wait ~2 minutes until Render shows **Live**, then open:
   ```
   https://<your-render-service>.onrender.com/api/health
   ```
   You should see:
   ```json
   {
     "status": "ok",
     "service": "sequencesky-api",
     "database": "postgres",
     "persistent": true
   }
   ```
   *(If `database` says `"postgres"` and `persistent` is `true`, Supabase is officially connected!)*

---

## Step 3 — Connect the Frontend to Your Live API

1. In GitHub repo **Settings → Secrets and variables → Actions → Variables**, create:
   - Name: `VITE_API_BASE_URL`
   - Value: `https://<your-render-service>.onrender.com` (no trailing slash)
2. Re-run the GitHub Pages workflow (or push a commit to `main`).
3. Refresh https://mukhtar03.github.io/sequencesky-agentic-seo/#/app/overview — the footer switches from *"Local browser-first mode"* to *"Connected API mode"*.

---

## Local Testing & Verification

```bash
npm run build:server
# Without DATABASE_URL (in-memory test mode):
npm run start:server
# With Supabase DATABASE_URL (persistent Postgres mode):
DATABASE_URL="postgres://..." npm run start:server
curl http://localhost:8787/api/health
```

## OAuth Callback URLs (Optional — Add Later)
- Google (GSC / GA4 / Gmail): `https://<your-render-service>.onrender.com/api/oauth/google/callback`
- GitHub PR Adapter: `https://<your-render-service>.onrender.com/api/oauth/github/callback`

## Rotate Secrets & Rollback
- **Disconnect provider:** `DELETE /api/integrations/:provider` deletes the encrypted row from `integration_secrets`.
- **Rotate `ENCRYPTION_KEY`:** Re-save workspace secrets under the new key before removing the old one.
- **Rollback frontend:** Revert to tag `backup/v0.2-mvp-working` (`d9edff9`).
