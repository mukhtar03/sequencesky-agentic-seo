# SequenceSky — Feature & Status Registry

**Last verified:** 2026-12-25  
**Source of truth:** `src/app/statusRegistry.ts` and `src/tools/registry.ts`

Statuses follow the strict honesty policy:
- `LIVE` — Deployed and verified end-to-end.
- `LOCAL` — Real working implementation locally (no paid key needed); not yet deployed on shared backend.
- `NEEDS_CONNECTION` — Real adapter & contract implemented; requires customer credentials / OAuth.
- `UNAVAILABLE` — Requires paid third-party subscription (e.g. Ahrefs/Semrush/DataForSEO); zero fabricated metrics.

## Core System

| Component | Status | Implementation | Tests |
|---|---|---|---|
| Command-First Autonomous Workspace | `LIVE` | `src/views/app/commandHome.ts` | `tests/e2e/verify_app.py` |
| Tactile 3D Intelligence Avatar + 2D Fallback | `LIVE` | `src/avatar/IntelligenceAvatar.ts` | `tests/e2e/verify_app.py` |
| Central Orchestrator & Policy Gate | `LOCAL` | `src/agents/orchestrator/workflowEngine.ts` | `tests/orchestrator.test.ts` |
| One-Prompt Campaigns & Auto-Brief | `LOCAL` | `src/views/app/campaigns.ts` | `tests/orchestrator.test.ts` |
| Tools Registry (72 concrete modules) | `LOCAL` | `src/tools/registry.ts` | `tests/tools.test.ts` |
| Deployable Cloudflare Worker API (Tasks 1–5) | `LOCAL` | `worker/src/index.ts` | `worker/tests/worker.test.ts` |
| Supabase Multi-Tenant Schema & RLS (22 tables) | `NEEDS_CONNECTION` | `supabase/migrations/001_multitenant_os.sql` | Apply in Supabase SQL Editor |
| Supabase Auth Screens & Session Guard | `LOCAL` | `src/auth/`, `src/views/auth.ts` | `tests/e2e/verify_app.py` |
| Multi-Tenant Workspaces (Individual/Agency/Corp) | `LOCAL` | `src/views/app/teamWorkspace.ts` | `worker/tests/worker.test.ts` |
| Customer Command Center & 15-Item Nav | `LOCAL` | `src/views/app/dashboard.ts`, `shell.ts` | `tests/e2e/verify_app.py` |
| Version-Bound One-Click Approval System | `LOCAL` | `src/views/app/approvals.ts` | `worker/tests/worker.test.ts` |
| Reports Library & Guest-Post / PR Records | `LOCAL` | `src/views/app/reports.ts`, `records.ts` | `tests/e2e/verify_app.py` |
| Proposed Pricing ($0/$19/$49/$99) & Billing UI | `NEEDS_CONNECTION` | `src/data/plans.ts`, `billing.ts` | Payments coming soon (no fake checkout) |
| Deployable Backend API (Node fallback) | `LOCAL` | `server/src/index.ts` | `server/tests/server.test.ts` |

## All Eight Specialist Agents

Every agent invokes real registered tools and persists real events (`queued` → `started` → `progress` → `waiting_approval` → `completed` / `failed`).

| Agent | Status | Module | Invoked Tools |
|---|---|---|---|
| 01 Site Intelligence | `LOCAL` | `src/agents/site-intelligence/index.ts` | `discoverSite`, `crawlSite`, `detectOrphanCandidates` |
| 02 Search Intelligence | `LOCAL` | `src/agents/search-intelligence/index.ts` | `opportunityScorer`, `keywordCluster`, `queryPageMapper` |
| 03 Technical SEO | `LOCAL` | `src/agents/technical-seo/index.ts` | `detectCanonicalIssues`, `detectIndexability`, `detectStructuredData`, `detectDuplicateMetadata`, `detectMobileSignals`, `detectBrokenLinks`, `detectInternalLinkIssues` |
| 04 Content Intelligence | `LOCAL` | `src/agents/content-intelligence/index.ts` | `detectThinContent`, `detectImageIssues`, `topicalMap`, `internalLinkSuggestions`, `contentGap`, `contentBrief` |
| 05 Authority & Digital PR | `LOCAL` | `src/agents/authority-pr/index.ts` | `publisherDiscovery`, `prospectDeduplication`, `publisherQualification`, `outreachPersonalizer`, `digitalPrResearch` |
| 06 AI Search Intelligence | `LOCAL` | `src/agents/ai-search/index.ts` | `llmCrawlerAccess`, `entityProfile`, `aiSearchReport` |
| 07 Performance & Learning | `LOCAL` | `src/agents/performance-learning/index.ts` | `reporting`, `changeImpact`, `generateTechnicalReport` |
| 08 Marketplace Ops | `LOCAL` | `src/agents/marketplace-ops/index.ts` | `campaignFromGoal`, `briefCompiler`, `campaignTimeline` |

## External Connectors (Honest Status)

| Connector | Status | Notes |
|---|---|---|
| OpenAI / Anthropic / Gemini / xAI / OpenRouter | `NEEDS_CONNECTION` | Implemented in `server/src/services/modelRouter.ts`. Customer BYOK only. |
| Google Search Console / GA4 / Bing Webmaster | `NEEDS_CONNECTION` | Real adapters in `src/tools/search/`. GSC CSV import works locally today. |
| WordPress REST API (draft-first) | `NEEDS_CONNECTION` | Implemented in `src/tools/integrations/wordpress.ts`. Approval-gated. |
| GitHub PR Adapter | `NEEDS_CONNECTION` | Implemented in `src/tools/integrations/githubPr.ts`. Approval-gated. |
| Email OAuth (Gmail / MS365) | `NEEDS_CONNECTION` | Implemented in `src/tools/integrations/emailOAuth.ts`. Drafts stay unsent until approved & connected. |
| PageSpeed Insights API | `NEEDS_CONNECTION` | Implemented in `src/tools/performance/pageSpeed.ts`. Lighthouse JSON import works offline. |
| Ahrefs / Semrush / Moz / DataForSEO | `UNAVAILABLE` | Requires paid customer subscriptions. Never fabricated. |
