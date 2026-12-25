import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import { parseSitemapUrls } from '../../audit/analyzer';

export const parseSitemapTool: ToolDefinition<{ xml: string; allowedOrigin?: string }, { urls: string[]; count: number }> = {
  id: 'parseSitemap',
  name: 'Parse Sitemap XML',
  ownerAgent: 'site-intelligence',
  description: 'Extracts valid HTTP/HTTPS <loc> URLs from XML sitemaps with origin filtering.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Pure deterministic XML parser.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'browser-crawl',
  inputSchemaSummary: '{ xml: string, allowedOrigin?: string }',
  outputSchemaSummary: '{ urls: string[], count: number }',
  limitations: ['Does not recursively fetch nested sitemap index files offline.'],
  testRef: 'tests/analyzer.test.ts',
  sourcePath: 'src/tools/site/parseSitemap.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const urls = parseSitemapUrls(input.xml || '', input.allowedOrigin ?? ctx.projectOrigin);
      return {
        ok: true,
        data: { urls, count: urls.length },
        evidence: [makeEvidence({ sourceType: 'browser-crawl', sourceName: 'parseSitemap', confidence: 1, confidenceReason: 'Exact XML <loc> extraction', rawRef: `${urls.length} URL(s) extracted`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: `Extracted ${urls.length} unique same-origin URL(s).`,
        warnings: [],
      };
    });
  },
};
