import type { DepartmentDef } from '../types/domain';

export const DEPARTMENTS: DepartmentDef[] = [
  {
    id: 'site-intelligence',
    num: '01',
    name: 'Site Intelligence',
    shortName: 'Site Intel',
    headline: 'Know your entire website.',
    summary: 'Website onboarding, crawl scope confirmation, sitemap discovery, and living page inventory.',
    outputLabel: 'Site graph & scope',
    glyph: '⌕',
    capabilities: ['Project onboarding', 'Explicit crawl scope', 'Sitemap & robots check', 'Page inventory'],
    status: 'Active in MVP',
  },
  {
    id: 'search-intelligence',
    num: '02',
    name: 'Search Intelligence',
    shortName: 'Search Intel',
    headline: 'See the search landscape clearly.',
    summary: 'First-party Google Search Console CSV imports today; OAuth API connectors in the backend phase.',
    outputLabel: 'Query & page map',
    glyph: '⌁',
    capabilities: ['GSC CSV local parsing', 'Clicks/impressions/CTR', 'Opportunity filtering', 'GSC/Bing OAuth (planned)'],
    status: 'Import-driven MVP',
  },
  {
    id: 'technical-seo',
    num: '03',
    name: 'Technical SEO Execution',
    shortName: 'Technical SEO',
    headline: 'Fix what holds growth back.',
    summary: 'Extract titles, meta, headings, canonicals, robots, links, images, and schema — with approval-gated plans.',
    outputLabel: 'Evidence findings',
    glyph: '⌘',
    capabilities: ['HTML signal audit', 'Action plan queue', 'Human approval trail', 'WordPress/GitHub PR (planned)'],
    status: 'Active in MVP',
  },
  {
    id: 'content-intelligence',
    num: '04',
    name: 'Content Intelligence',
    shortName: 'Content Intel',
    headline: 'Publish with a purpose.',
    summary: 'Analyze word count, heading hierarchy, intent cues, and internal link candidates from audited pages.',
    outputLabel: 'Content briefs',
    glyph: '✳',
    capabilities: ['Heading & depth check', 'Internal link hints', 'Brief generator', 'Decay analysis via GSC'],
    status: 'Active in MVP',
  },
  {
    id: 'authority-pr',
    num: '05',
    name: 'Authority & Digital PR',
    shortName: 'Authority & PR',
    headline: 'Build authority with context.',
    summary: 'Evidence-based publisher evaluation, transparent paid-placement tracking, and rel attribute verification.',
    outputLabel: 'Publisher evidence',
    glyph: '◎',
    capabilities: ['Candidate evaluation', 'Sponsored/nofollow labels', 'Zero fake DR scores', 'Digital PR campaigns'],
    status: 'Workflow MVP',
  },
  {
    id: 'ai-search',
    num: '06',
    name: 'AI Search Intelligence',
    shortName: 'AI Search',
    headline: 'Understand the answer layer.',
    summary: 'Check technical crawlability, robots rules, structured data, and entity clarity without claiming private algorithms.',
    outputLabel: 'Accessibility checks',
    glyph: '◉',
    capabilities: ['Robots crawlability', 'JSON-LD validation', 'Content clarity checks', 'Entity consistency'],
    status: 'Active in MVP',
  },
  {
    id: 'performance-learning',
    num: '07',
    name: 'Performance & Learning',
    shortName: 'Performance',
    headline: 'Learn from real outcomes.',
    summary: 'Track audit runs, approval decisions, verification notes, retries, and immutable activity events over time.',
    outputLabel: 'Audit trail',
    glyph: '↗',
    capabilities: ['Audit history diff', 'Approval outcome log', 'Verification notes', 'Confidence & uncertainty'],
    status: 'Active in MVP',
  },
  {
    id: 'marketplace-ops',
    num: '08',
    name: 'Marketplace Operations',
    shortName: 'Marketplace',
    headline: 'Move business work forward.',
    summary: 'Buyer briefs, publisher candidates, outreach drafts, negotiations, orders, and live link verification.',
    outputLabel: 'Buyer ↔ Publisher',
    glyph: '⇄',
    capabilities: ['Buyer briefs', 'Outreach drafts (no auto-send)', 'Order tracking', 'Live link verification'],
    status: 'Workflow MVP',
  },
];

export interface IntegrationDef {
  id: string;
  name: string;
  category: 'ai' | 'seo' | 'cms' | 'mcp';
  status: 'Local CSV ready' | 'BYOK planned' | 'OAuth planned' | 'Connector planned' | 'Trust-review required';
  costNote: string;
  description: string;
  capabilities?: string[];
}

export const INTEGRATIONS_CATALOG: IntegrationDef[] = [
  // AI Providers (15 from brief)
  { id: 'openai', name: 'OpenAI', category: 'ai', status: 'BYOK planned', costNote: 'Customer API billing', description: 'GPT reasoning and tool-calling adapter via customer-owned key (server-side proxy required).', capabilities: ['Chat', 'Structured JSON', 'Tool calling'] },
  { id: 'anthropic', name: 'Anthropic Claude', category: 'ai', status: 'BYOK planned', costNote: 'Customer API billing', description: 'Long-context technical auditing and editorial brief synthesis.', capabilities: ['Chat', 'Long context', 'Tool calling'] },
  { id: 'gemini', name: 'Google Gemini / Vertex AI', category: 'ai', status: 'BYOK planned', costNote: 'Customer API billing', description: 'Fast multimodal analysis and structured data inspection.', capabilities: ['Chat', 'Multimodal', 'Structured JSON'] },
  { id: 'grok', name: 'xAI Grok', category: 'ai', status: 'BYOK planned', costNote: 'Customer API billing', description: 'Optional provider adapter for reasoning and drafting tasks.', capabilities: ['Chat'] },
  { id: 'mistral', name: 'Mistral', category: 'ai', status: 'BYOK planned', costNote: 'Customer API billing', description: 'Efficient European-hosted model options for high-volume classification.', capabilities: ['Chat', 'Structured JSON'] },
  { id: 'deepseek', name: 'DeepSeek', category: 'ai', status: 'BYOK planned', costNote: 'Customer API billing', description: 'Cost-efficient reasoning adapter subject to customer privacy policy.', capabilities: ['Chat', 'Reasoning'] },
  { id: 'cohere', name: 'Cohere', category: 'ai', status: 'BYOK planned', costNote: 'Customer API billing', description: 'Enterprise retrieval, embeddings, and reranking adapter.', capabilities: ['Embeddings', 'Rerank'] },
  { id: 'llama', name: 'Meta Llama (hosted)', category: 'ai', status: 'BYOK planned', costNote: 'Host API billing', description: 'Open-weights Llama models via an authorized inference provider.', capabilities: ['Chat'] },
  { id: 'groq', name: 'Groq', category: 'ai', status: 'BYOK planned', costNote: 'Customer API billing', description: 'Ultra-low latency inference for fast triage workflows.', capabilities: ['Fast inference'] },
  { id: 'cerebras', name: 'Cerebras', category: 'ai', status: 'BYOK planned', costNote: 'Customer API billing', description: 'High-speed hosted open-weights inference.', capabilities: ['Fast inference'] },
  { id: 'together', name: 'Together AI', category: 'ai', status: 'BYOK planned', costNote: 'Customer API billing', description: 'Flexible multi-model open-weights endpoint.', capabilities: ['Chat', 'Embeddings'] },
  { id: 'fireworks', name: 'Fireworks AI', category: 'ai', status: 'BYOK planned', costNote: 'Customer API billing', description: 'Fast structured output and function-calling host.', capabilities: ['Chat', 'Structured JSON'] },
  { id: 'openrouter', name: 'OpenRouter', category: 'ai', status: 'BYOK planned', costNote: 'Customer API billing', description: 'Single customer-owned gateway across multiple LLM providers.', capabilities: ['Multi-model routing'] },
  { id: 'bedrock', name: 'AWS Bedrock', category: 'ai', status: 'BYOK planned', costNote: 'Customer AWS account', description: 'Enterprise IAM-scoped model access in customer VPC region.', capabilities: ['Enterprise IAM'] },
  { id: 'azure', name: 'Azure AI Foundry', category: 'ai', status: 'BYOK planned', costNote: 'Customer Azure account', description: 'Enterprise compliance-ready Azure-hosted model endpoints.', capabilities: ['Enterprise RBAC'] },

  // SEO & Analytics
  { id: 'gsc', name: 'Google Search Console', category: 'seo', status: 'Local CSV ready', costNote: 'Free first-party data', description: 'Import GSC CSV exports locally right now. OAuth API sync planned for backend phase.' },
  { id: 'ga4', name: 'Google Analytics 4', category: 'seo', status: 'OAuth planned', costNote: 'Free first-party data', description: 'Connect landing page engagement and conversion signals via read-only OAuth.' },
  { id: 'bing', name: 'Bing Webmaster Tools', category: 'seo', status: 'OAuth planned', costNote: 'Free first-party data', description: 'Query, crawl, and IndexNow integration for Microsoft Bing.' },
  { id: 'psi', name: 'PageSpeed Insights / Lighthouse', category: 'seo', status: 'Connector planned', costNote: 'Free quota limits apply', description: 'Core Web Vitals and performance field/lab evidence.' },
  { id: 'ahrefs', name: 'Ahrefs', category: 'seo', status: 'BYOK planned', costNote: 'Requires paid Ahrefs plan', description: 'Bring your own Ahrefs subscription — SequenceSky never fabricates DR or backlinks.' },
  { id: 'semrush', name: 'Semrush', category: 'seo', status: 'BYOK planned', costNote: 'Requires paid Semrush plan', description: 'Import or connect authorized Semrush exports under your account terms.' },
  { id: 'moz', name: 'Moz', category: 'seo', status: 'BYOK planned', costNote: 'Requires Moz API access', description: 'Optional link authority metrics from customer-owned API credentials.' },
  { id: 'majestic', name: 'Majestic', category: 'seo', status: 'BYOK planned', costNote: 'Requires Majestic plan', description: 'Optional citation/trust flow imports from authorized customer account.' },
  { id: 'dataforseo', name: 'DataForSEO', category: 'seo', status: 'BYOK planned', costNote: 'Pay-as-you-go provider billing', description: 'Optional SERP and keyword endpoint through customer account.' },

  // CMS & Developer
  { id: 'wordpress', name: 'WordPress', category: 'cms', status: 'OAuth planned', costNote: 'Customer WordPress site', description: 'First execution target: draft metadata/content updates with explicit human approval and rollback.' },
  { id: 'github', name: 'GitHub', category: 'cms', status: 'OAuth planned', costNote: 'Free for public / customer plan', description: 'Open scoped Pull Requests for static/developer-managed websites.' },
  { id: 'shopify', name: 'Shopify', category: 'cms', status: 'Connector planned', costNote: 'Customer store plan', description: 'Planned later: collection/product SEO metadata and structured data fixes.' },
  { id: 'email', name: 'Email / Outreach Provider', category: 'cms', status: 'Connector planned', costNote: 'Customer mail account', description: 'Drafts only today. Live sending requires approved channel, consent, and anti-spam controls.' },

  // MCP & Custom
  { id: 'mcp-generic', name: 'MCP Connectors', category: 'mcp', status: 'Trust-review required', costNote: 'Depends on server', description: 'No arbitrary MCP server access is permitted without explicit trust review and scoped allowlists.' },
  { id: 'custom-rest', name: 'Custom REST Webhook', category: 'mcp', status: 'Trust-review required', costNote: 'Customer endpoint', description: 'Scoped read-only webhooks with SSRF protection once server-side worker is deployed.' },
];

export interface SamplePageFixture {
  url: string;
  html: string;
}

/**
 * Embedded realistic demo site HTML — parsed by the EXACT SAME real HTML analyzer
 * so reviewers can test the full Day 2 flow end-to-end without CORS issues.
 * Always visibly labeled DEMO DATA throughout the UI.
 */
export const DEMO_SITE_ORIGIN = 'https://demo-bakery.sequencesky.example';
export const DEMO_SITE_ROBOTS = `User-agent: *
Allow: /
Disallow: /wp-admin/
Sitemap: ${DEMO_SITE_ORIGIN}/sitemap.xml
`;

export const DEMO_SITE_FIXTURES: SamplePageFixture[] = [
  {
    url: `${DEMO_SITE_ORIGIN}/`,
    html: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Home</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="canonical" href="https://demo-bakery.sequencesky.example/">
  <meta property="og:title" content="Northside Artisan Bakery">
</head>
<body>
  <h1>Fresh Sourdough Bread Baked Every Morning</h1>
  <h1>Order Online for Same-Day Pickup</h1>
  <p>Northside Artisan Bakery crafts slow-fermented sourdough loaves, seasonal pastries, and whole-grain baguettes using regional organic flour milled within fifty miles of our downtown kitchen.</p>
  <img src="/images/sourdough.jpg">
  <img src="/images/croissant.jpg" alt="Flaky butter croissants cooling on a bakery rack">
  <a href="/menu">Explore our menu</a>
  <a href="/catering">Corporate catering</a>
  <a href="/about">Our story</a>
  <a href="https://instagram.com/examplebakery" target="_blank">Instagram</a>
</body>
</html>`,
  },
  {
    url: `${DEMO_SITE_ORIGIN}/menu`,
    html: `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <title>Bakery Menu — Sourdough, Pastries, Cakes and Coffee | Northside Artisan Bakery</title>
  <meta name="description" content="Browse our daily artisan bakery menu including country sourdough, rye loaves, almond croissants, seasonal fruit tarts, and espresso drinks.">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="index, follow">
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "Bakery",
    "name": "Northside Artisan Bakery",
    "servesCuisine": "Bakery"
  }
  </script>
</head>
<body>
  <h1>Daily Menu</h1>
  <h3>Breads</h3>
  <p>Our naturally leavened loaves ferment for twenty-eight hours before baking on stone decks.</p>
  <p>Available daily: Country Boule, Seeded Rye, Rosemary Focaccia, Olive Ciabatta.</p>
  <img src="/images/boule.jpg" alt="Country sourdough boule">
  <a href="/">Home</a>
  <a href="/catering">Catering packages</a>
</body>
</html>`,
  },
  {
    url: `${DEMO_SITE_ORIGIN}/catering`,
    html: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Office & Event Catering | Northside Artisan Bakery</title>
  <meta name="description" content="Pastry boxes and sandwich platters for meetings.">
  <meta name="robots" content="noindex, follow">
  <link rel="canonical" href="https://old-domain.example/catering">
  <meta property="og:title" content="Catering">
  <meta property="og:description" content="Event catering trays.">
  <script type="application/ld+json">{ invalid json here </script>
</head>
<body>
  <h2>Corporate Catering Trays</h2>
  <p>Breakfast boxes for teams of ten to one hundred guests.</p>
  <img src="/images/platter.jpg">
  <img src="/images/coffee.jpg">
  <a href="/">Back home</a>
  <a href="/menu">See full menu</a>
</body>
</html>`,
  },
  {
    url: `${DEMO_SITE_ORIGIN}/about`,
    html: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>About Northside Artisan Bakery — Est. 2019</title>
  <meta name="description" content="Learn how Northside Artisan Bakery sources organic stone-milled grains and supports local farmers since 2019.">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="canonical" href="https://demo-bakery.sequencesky.example/about">
  <meta property="og:title" content="About Northside Artisan Bakery">
  <meta property="og:description" content="Our bakers, flour millers, and slow fermentation craft.">
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    "name": "Northside Artisan Bakery"
  }
  </script>
</head>
<body>
  <h1>Our Story & Craft</h1>
  <h2>Grain Sourcing</h2>
  <p>Every bag of wheat, spelt, and rye comes from certified regenerative farms located within driving distance of our kitchen. Milling fresh each week preserves delicate aromas and essential nutrients that industrial white flour leaves behind.</p>
  <h2>Our Bakers</h2>
  <p>Led by head baker Hannah Lin and pastry chef Tomas Rivera, our team arrives before dawn to shape, score, and steam-bake each batch by hand. We partner with neighborhood schools and food pantries to donate unsold bread every evening.</p>
  <img src="/images/team.jpg" alt="Northside Artisan Bakery team shaping dough">
  <a href="/">Home</a>
  <a href="/menu">Daily menu</a>
  <a href="https://example.org/grain-partner" rel="sponsored nofollow">Partner grain mill</a>
</body>
</html>`,
  },
];
