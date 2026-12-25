import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import { normalizeUrl } from '../../core/utils';
import { extractRobotsTxt, parseSitemapUrls } from '../../audit/analyzer';

export interface DiscoverSiteInput { url: string; }
export interface DiscoverSiteOutput { normalizedUrl: string; origin: string; robotsUrl: string; sitemapUrls: string[]; robotsReadable: boolean; note: string; }

export const discoverSiteTool: ToolDefinition<DiscoverSiteInput, DiscoverSiteOutput> = {
  id: 'discoverSite',
  name: 'Discover Site',
  ownerAgent: 'site-intelligence',
  description: 'Normalizes URL, checks robots.txt, and discovers public sitemap URLs.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Runs directly in browser via CORS-safe fetch with fallback notes.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'browser-crawl',
  inputSchemaSummary: '{ url: string }',
  outputSchemaSummary: '{ normalizedUrl, origin, robotsUrl, sitemapUrls[], robotsReadable }',
  limitations: ['Browser CORS may block cross-origin robots.txt reads.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/site/discoverSite.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const norm = normalizeUrl(input.url || ctx.projectUrl);
      if (!norm) return { ok: false, data: null as unknown as DiscoverSiteOutput, evidence: [], summary: 'Invalid URL', warnings: ['Provide a valid http/https URL'], error: 'Invalid URL' };
      const robotsUrl = `${norm.origin}/robots.txt`;
      let sitemapUrls: string[] = [];
      let robotsReadable = false;
      let note = 'Normalized target URL.';
      try {
        const resp = await fetch(robotsUrl, { mode: 'cors', credentials: 'omit', signal: ctx.signal });
        if (resp.ok) {
          const text = await resp.text();
          const parsed = extractRobotsTxt(text, robotsUrl);
          robotsReadable = true;
          sitemapUrls = parsed.sitemaps;
          if (parsed.sitemaps[0]) {
            try {
              const sm = await fetch(parsed.sitemaps[0], { mode: 'cors', credentials: 'omit', signal: ctx.signal });
              if (sm.ok) sitemapUrls = Array.from(new Set([...sitemapUrls, ...parseSitemapUrls(await sm.text(), norm.origin).slice(0, 20)]));
            } catch { /* ignore sitemap CORS */ }
          }
          note = `robots.txt read; discovered ${sitemapUrls.length} sitemap/URL reference(s).`;
        } else note = `robots.txt returned HTTP ${resp.status}.`;
      } catch {
        note = 'robots.txt blocked by browser CORS or unreachable host.';
      }
      return {
        ok: true,
        data: { normalizedUrl: norm.url, origin: norm.origin, robotsUrl, sitemapUrls, robotsReadable, note },
        evidence: [makeEvidence({ sourceType: robotsReadable ? 'browser-crawl' : 'unavailable', sourceName: 'discoverSite', sourceUrl: robotsUrl, confidence: robotsReadable ? 0.95 : 0.4, confidenceReason: robotsReadable ? 'Direct robots.txt response' : 'Browser CORS prevented direct robots read', rawRef: note, projectId: ctx.projectId, affectedEntity: norm.origin })],
        summary: note,
        warnings: robotsReadable ? [] : [note],
      };
    });
  },
};
