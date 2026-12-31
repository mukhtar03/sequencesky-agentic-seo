# Cost & Limits Review (Official Docs — December 2026)

**Last verified:** 2026-12-31 against official Cloudflare and Supabase documentation.

## Cloudflare Services Comparison

| Service | Free Tier Allowance | Key Limits on Free | Paid Baseline & Overages | Needed for SEO MVP? |
|---|---|---|---|---|
| **Pages** *(static hosting)* | **Unlimited** static asset requests & bandwidth | 500 builds/month (account-wide), 1 concurrent build, 20,000 files/site, 25 MiB/file, 100 custom domains/project | Included in Workers Paid (`$5/mo`) for higher build/file limits | **YES** (`sequencesky-seo-web-*`) |
| **Workers** *(API runtime)* | **100,000 requests/day** across account | **10 ms CPU time/request**, 128 MB RAM, 50 external subrequests/request. Over-limit requests fail with error until midnight UTC (**no surprise bill**). | Workers Paid: **`$5/mo`** includes 10M requests + 30M CPU ms (default 30 s CPU, up to 5 min); `$0.30/M` req, `$0.02/M` CPU ms | **YES** (`sequencesky-seo-api-*`) |
| **Pages Functions** | Shares Workers Free quota (100k req/day, 10 ms CPU) | Same as Workers Free | Same as Workers Paid | **NO** (use standalone Worker for clean separation) |
| **R2** *(object storage)* | 10 GB-month, 1M Class A ops, 10M Class B ops, **$0 egress** | Storage/op caps apply | Pay-as-you-go beyond free tier; note Standard storage rate changes to `$0.0185/GB-mo` starting Jan 1, 2027 for new subscriptions | **NO** (defer) |
| **D1** *(serverless SQL)* | Free tier available with daily row caps | Separate DB would split data from Supabase Auth/Postgres | Usage-based beyond free tier | **NO** (using Supabase Postgres) |
| **Queues** | Available on Workers Free (with free-tier limits) | Strict message/op limits on Free | Usage-based on Workers Paid | **NO** (defer until async crawls need it) |
| **Workflows** | Available on Free & Paid (100k req/day, 10 ms CPU, 1 GB storage on Free) | Free CPU & subrequest caps apply | Per-step & storage billing on Workers Paid (effective Aug 2026) | **NO** (defer until durable multi-step jobs needed) |

*Note: Exact account-level plan status is currently **UNVERIFIED** until `billing:read` is granted.*

## Supabase Plans Comparison

| Feature | Free Plan (`$0/mo` — **Current Org Plan**) | Pro Plan (`from $25/mo`) |
|---|---|---|
| Active Projects | **2 active projects** per org *(paused don't count)* | Multiple projects (usage/compute billed per project; includes `$10/mo` compute credit) |
| Database Size | **500 MB** per project (shared CPU) | 8 GB disk per project, then `$0.125/GB` |
| Egress | **5 GB** uncached + **5 GB** cached / month | 250 GB / month |
| File Storage | **1 GB** | 100 GB |
| Auth MAUs | **50,000 MAU** | 100,000 MAU, then `$0.00325/MAU` |
| Edge Functions | **500,000 invocations/mo** | Higher included allocation |
| Inactivity Pausing | **Pauses after 7 days of inactivity** (manual resume) | **Does not pause** |
| Automated Backups | **None** | Daily backups (7-day retention) |
| Exceeding Quotas | Fair Use Policy may restrict API (HTTP `402`) until reset/upgrade | Overage billing |

## Summary

1. **What we can use for free (`$0/mo`):**
   - Cloudflare Pages (`sequencesky-seo-web-prod`, `sequencesky-seo-web-dev`)
   - Cloudflare Workers (`sequencesky-seo-api-prod`, `sequencesky-seo-api-dev`)
   - Supabase Free project slot #2 (`sequencesky-seo-prod`)
2. **Important limits to watch:**
   - Cloudflare Workers Free **10 ms CPU/request** and **50 subrequests/request** (keep server-side crawls tightly bounded per request!).
   - Supabase Free **2 active project limit** (slot #1 is `Sequencesky`/Vouch; slot #2 will be `sequencesky-seo-prod`).
   - Supabase Free **7-day inactivity pause** and **no automated backups**.
3. **What could cause unexpected charges:**
   - Enabling paid add-ons (R2/Queues/Workflows overages on paid plans, extra Supabase compute instances, or upgrading to Pro). None of these will be enabled without explicit approval.
4. **Clear upgrade triggers:**
   - Move **Cloudflare Workers** to Paid (`$5/mo`) when you need >10 ms CPU per request for heavier crawls/parsing, >50 subrequests, or >100k req/day.
   - Move **Supabase** to Pro (`$25/mo`) before onboarding paying customers (eliminates 7-day pausing, adds daily backups, increases DB/egress limits, and allows a dedicated `sequencesky-seo-dev` cloud project).
5. **What to avoid for now:** R2, D1, KV, Queues, Workflows, and extra Supabase schemas/projects.
