import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

export interface DetectCmsOutput { detected: Array<{ tech: string; signal: string }>; }

const SIGNATURES: Array<[string, RegExp, string]> = [
  ['WordPress', /wp-content|wp-includes|generator[^>]*wordpress/i, 'Detected wp-content/wp-includes or WordPress generator meta'],
  ['Shopify', /cdn\.shopify\.com|Shopify\.theme/i, 'Detected Shopify CDN or theme global'],
  ['Webflow', /data-wf-page|webflow\.js/i, 'Detected Webflow page attribute or script'],
  ['Next.js', /__NEXT_DATA__|\/_next\/static\//i, 'Detected Next.js hydration payload or _next assets'],
  ['React / Vite', /\/assets\/index-[a-zA-Z0-9_-]+\.js|data-reactroot/i, 'Detected Vite hashed bundle or React root'],
  ['Yoast SEO', /yoast-schema-graph|yoast seo plugin/i, 'Detected Yoast SEO marker'],
  ['Cloudflare', /cf-ray|cloudflareinsights/i, 'Detected Cloudflare script/marker'],
];

export const detectCmsTool: ToolDefinition<{ html: string; url?: string }, DetectCmsOutput> = {
  id: 'detectCms',
  name: 'Detect CMS & Tech Stack',
  ownerAgent: 'site-intelligence',
  description: 'Identifies CMS/framework only when concrete HTML evidence signatures match.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Signature-based HTML evidence inspection.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'browser-crawl',
  inputSchemaSummary: '{ html: string, url?: string }',
  outputSchemaSummary: '{ detected: [{ tech, signal }] }',
  limitations: ['Cannot detect server-side tech hidden behind CDNs or stripped headers.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/site/detectCms.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const detected = SIGNATURES.filter(([, re]) => re.test(input.html || '')).map(([tech, , signal]) => ({ tech, signal }));
      return {
        ok: true,
        data: { detected },
        evidence: [makeEvidence({ sourceType: detected.length ? 'browser-crawl' : 'unavailable', sourceName: 'detectCms', sourceUrl: input.url ?? ctx.projectUrl, confidence: detected.length ? 0.85 : 0.3, confidenceReason: detected.length ? 'Matched explicit HTML markers' : 'No known signature found in provided HTML', rawRef: detected.map((d) => d.tech).join(', ') || 'none', projectId: ctx.projectId, affectedEntity: input.url ?? ctx.projectUrl })],
        summary: detected.length ? `Detected: ${detected.map((d) => d.tech).join(', ')}` : 'No CMS signature confidently matched.',
        warnings: [],
      };
    });
  },
};
