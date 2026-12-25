import type { RegistryStatus } from '../tools/contracts';

export interface StatusEntry {
  id: string;
  name: string;
  category: 'core' | 'agent' | 'connector' | 'workflow' | 'backend' | 'avatar';
  status: RegistryStatus;
  implementationPath: string;
  tests: string;
  credentialsNeeded: string;
  limitations: string;
  lastVerified: string;
}

export const VERIFIED_DATE = '2026-12-25';

export const STATUS_REGISTRY: StatusEntry[] = [
  // Core & Backend
  {
    id: 'backend-api',
    name: 'SequenceSky Backend API (Node/TS + Tenant DB + Secret Vault)',
    category: 'backend',
    status: 'LOCAL',
    implementationPath: 'server/src/index.ts',
    tests: 'server/tests/server.test.ts',
    credentialsNeeded: 'DATABASE_URL, ENCRYPTION_KEY, SESSION_SECRET when deployed',
    limitations: 'Runnable locally with JSON/SQLite-compatible repository; external host deployment needs founder account.',
    lastVerified: VERIFIED_DATE,
  },
  {
    id: 'frontend-command-os',
    name: 'Command-First Autonomous Workspace UI',
    category: 'core',
    status: 'LIVE',
    implementationPath: 'src/views/app/commandHome.ts',
    tests: 'tests/e2e/verify_app.py',
    credentialsNeeded: 'None (browser-first)',
    limitations: 'Local browser persistence unless VITE_API_BASE_URL is connected.',
    lastVerified: VERIFIED_DATE,
  },
  {
    id: 'intelligence-avatar',
    name: 'Tactile 3D Intelligence Avatar (WebGL + 2D Fallback)',
    category: 'avatar',
    status: 'LIVE',
    implementationPath: 'src/avatar/IntelligenceAvatar.ts',
    tests: 'tests/e2e/verify_app.py',
    credentialsNeeded: 'None (locally bundled Three.js)',
    limitations: 'Automatically switches to labeled 2D fallback when WebGL is unavailable.',
    lastVerified: VERIFIED_DATE,
  },
  {
    id: 'orchestrator-engine',
    name: 'Central Workflow Orchestrator & Policy Gate',
    category: 'workflow',
    status: 'LOCAL',
    implementationPath: 'src/agents/orchestrator/workflowEngine.ts',
    tests: 'tests/orchestrator.test.ts',
    credentialsNeeded: 'None for deterministic workflows; BYOK key optional for LLM planning',
    limitations: 'Executes locally in browser or server-side when backend URL is connected.',
    lastVerified: VERIFIED_DATE,
  },
  // All 8 Agents
  {
    id: 'agent-site-intelligence',
    name: 'Agent 01 — Site Intelligence',
    category: 'agent',
    status: 'LOCAL',
    implementationPath: 'src/agents/site-intelligence/index.ts',
    tests: 'tests/orchestrator.test.ts',
    credentialsNeeded: 'None for public CORS-open / imported HTML',
    limitations: 'Browser CORS prevents cross-origin reads for restricted hosts without server proxy.',
    lastVerified: VERIFIED_DATE,
  },
  {
    id: 'agent-search-intelligence',
    name: 'Agent 02 — Search Intelligence',
    category: 'agent',
    status: 'LOCAL',
    implementationPath: 'src/agents/search-intelligence/index.ts',
    tests: 'tests/tools.test.ts',
    credentialsNeeded: 'Optional Google OAuth for live GSC/GA4 sync',
    limitations: 'Uses real imported GSC CSV locally; live API sync needs OAuth credentials.',
    lastVerified: VERIFIED_DATE,
  },
  {
    id: 'agent-technical-seo',
    name: 'Agent 03 — Technical SEO Execution',
    category: 'agent',
    status: 'LOCAL',
    implementationPath: 'src/agents/technical-seo/index.ts',
    tests: 'tests/orchestrator.test.ts',
    credentialsNeeded: 'Optional WordPress / GitHub OAuth for live site apply',
    limitations: 'Diagnosis, before/after proposals, and approvals work locally; live writes need CMS credentials.',
    lastVerified: VERIFIED_DATE,
  },
  {
    id: 'agent-content-intelligence',
    name: 'Agent 04 — Content Intelligence',
    category: 'agent',
    status: 'LOCAL',
    implementationPath: 'src/agents/content-intelligence/index.ts',
    tests: 'tests/tools.test.ts',
    credentialsNeeded: 'Optional LLM BYOK for prose drafting',
    limitations: 'Deterministic intent, clusters, briefs, schema & internal links run with zero API key.',
    lastVerified: VERIFIED_DATE,
  },
  {
    id: 'agent-authority-pr',
    name: 'Agent 05 — Authority, Guest Posting & Digital PR',
    category: 'agent',
    status: 'LOCAL',
    implementationPath: 'src/agents/authority-pr/index.ts',
    tests: 'tests/tools.test.ts',
    credentialsNeeded: 'Optional email OAuth & licensed prospect API',
    limitations: 'Uses customer CSV imports & public URL checks; zero fabricated publisher inventory.',
    lastVerified: VERIFIED_DATE,
  },
  {
    id: 'agent-ai-search',
    name: 'Agent 06 — AI Search Intelligence',
    category: 'agent',
    status: 'LOCAL',
    implementationPath: 'src/agents/ai-search/index.ts',
    tests: 'tests/tools.test.ts',
    credentialsNeeded: 'Optional licensed citation API',
    limitations: 'Checks crawler access, robots, entity consistency & imported citation logs; never guesses rankings.',
    lastVerified: VERIFIED_DATE,
  },
  {
    id: 'agent-performance-learning',
    name: 'Agent 07 — Performance & Learning',
    category: 'agent',
    status: 'LOCAL',
    implementationPath: 'src/agents/performance-learning/index.ts',
    tests: 'tests/tools.test.ts',
    credentialsNeeded: 'Optional PageSpeed Insights API key for higher quota',
    limitations: 'Lighthouse JSON import and snapshot regression detection work locally.',
    lastVerified: VERIFIED_DATE,
  },
  {
    id: 'agent-marketplace-ops',
    name: 'Agent 08 — Marketplace & Business Operations',
    category: 'agent',
    status: 'LOCAL',
    implementationPath: 'src/agents/marketplace-ops/index.ts',
    tests: 'tests/orchestrator.test.ts',
    credentialsNeeded: 'Email OAuth & payment processor for live sends/payments',
    limitations: 'One-prompt campaign intake, brief compilation, qualification, drafts & order creation work locally.',
    lastVerified: VERIFIED_DATE,
  },
  // External Connectors
  { id: 'conn-openai', name: 'OpenAI API (BYOK)', category: 'connector', status: 'NEEDS_CONNECTION', implementationPath: 'server/src/services/modelRouter.ts', tests: 'server/tests/server.test.ts', credentialsNeeded: 'OPENAI_API_KEY (encrypted server-side)', limitations: 'Customer pays OpenAI directly.', lastVerified: VERIFIED_DATE },
  { id: 'conn-anthropic', name: 'Anthropic Claude API (BYOK)', category: 'connector', status: 'NEEDS_CONNECTION', implementationPath: 'server/src/services/modelRouter.ts', tests: 'server/tests/server.test.ts', credentialsNeeded: 'ANTHROPIC_API_KEY', limitations: 'Customer pays Anthropic directly.', lastVerified: VERIFIED_DATE },
  { id: 'conn-gemini', name: 'Google Gemini API (BYOK)', category: 'connector', status: 'NEEDS_CONNECTION', implementationPath: 'server/src/services/modelRouter.ts', tests: 'server/tests/server.test.ts', credentialsNeeded: 'GEMINI_API_KEY', limitations: 'Free/paid quota per customer account.', lastVerified: VERIFIED_DATE },
  { id: 'conn-xai', name: 'xAI Grok API (BYOK)', category: 'connector', status: 'NEEDS_CONNECTION', implementationPath: 'server/src/services/modelRouter.ts', tests: 'server/tests/server.test.ts', credentialsNeeded: 'XAI_API_KEY', limitations: 'Customer pays xAI directly.', lastVerified: VERIFIED_DATE },
  { id: 'conn-openrouter', name: 'OpenRouter Gateway (BYOK)', category: 'connector', status: 'NEEDS_CONNECTION', implementationPath: 'server/src/services/modelRouter.ts', tests: 'server/tests/server.test.ts', credentialsNeeded: 'OPENROUTER_API_KEY', limitations: 'Customer pays OpenRouter directly.', lastVerified: VERIFIED_DATE },
  { id: 'conn-gsc', name: 'Google Search Console OAuth', category: 'connector', status: 'NEEDS_CONNECTION', implementationPath: 'src/tools/search/googleSearchConsole.ts', tests: 'tests/tools.test.ts', credentialsNeeded: 'GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET', limitations: 'CSV import works locally right now.', lastVerified: VERIFIED_DATE },
  { id: 'conn-ga4', name: 'Google Analytics 4 Data API', category: 'connector', status: 'NEEDS_CONNECTION', implementationPath: 'src/tools/search/googleAnalytics.ts', tests: 'tests/tools.test.ts', credentialsNeeded: 'Google OAuth analytics.readonly scope', limitations: 'Requires connected GA4 property.', lastVerified: VERIFIED_DATE },
  { id: 'conn-bing', name: 'Bing Webmaster Tools API', category: 'connector', status: 'NEEDS_CONNECTION', implementationPath: 'src/tools/search/bingWebmaster.ts', tests: 'tests/tools.test.ts', credentialsNeeded: 'BING_WEBMASTER_API_KEY', limitations: 'Needs verified Bing property.', lastVerified: VERIFIED_DATE },
  { id: 'conn-wordpress', name: 'WordPress REST API (Draft-first)', category: 'connector', status: 'NEEDS_CONNECTION', implementationPath: 'src/tools/integrations/wordpress.ts', tests: 'tests/tools.test.ts', credentialsNeeded: 'WP site URL + Application Password (encrypted)', limitations: 'Requires approval before any live post update.', lastVerified: VERIFIED_DATE },
  { id: 'conn-github', name: 'GitHub PR Adapter', category: 'connector', status: 'NEEDS_CONNECTION', implementationPath: 'src/tools/integrations/githubPr.ts', tests: 'tests/tools.test.ts', credentialsNeeded: 'GitHub OAuth token with repo/PR scope', limitations: 'Opens reviewable PRs; never force-pushes main.', lastVerified: VERIFIED_DATE },
  { id: 'conn-email', name: 'Email OAuth (Gmail / Microsoft 365)', category: 'connector', status: 'NEEDS_CONNECTION', implementationPath: 'src/tools/integrations/emailOAuth.ts', tests: 'tests/tools.test.ts', credentialsNeeded: 'Gmail or MS365 OAuth credentials', limitations: 'Outreach drafts stay unsent until approved & connected.', lastVerified: VERIFIED_DATE },
  { id: 'conn-psi', name: 'PageSpeed Insights API', category: 'connector', status: 'NEEDS_CONNECTION', implementationPath: 'src/tools/performance/pageSpeed.ts', tests: 'tests/tools.test.ts', credentialsNeeded: 'Optional PAGESPEED_API_KEY', limitations: 'Public quota is low; Lighthouse JSON import works offline.', lastVerified: VERIFIED_DATE },
  { id: 'conn-ahrefs', name: 'Ahrefs / Semrush / Moz / DataForSEO', category: 'connector', status: 'UNAVAILABLE', implementationPath: 'src/tools/search/serpProvider.ts', tests: 'tests/tools.test.ts', credentialsNeeded: 'Paid customer subscription API key', limitations: 'SequenceSky does not recreate paid backlink/keyword indexes.', lastVerified: VERIFIED_DATE },
];

export function getStatusById(id: string): StatusEntry | undefined {
  return STATUS_REGISTRY.find((s) => s.id === id);
}
