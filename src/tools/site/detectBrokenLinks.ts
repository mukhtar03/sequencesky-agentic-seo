import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import type { PageAudit } from '../../types/domain';

export const detectBrokenLinksTool: ToolDefinition<{ pages: PageAudit[] }, { brokenPages: Array<{ url: string; status: number | null; reason: string }>; blockedCount: number }> = {
  id: 'detectBrokenLinks',
  name: 'Detect Broken Links',
  ownerAgent: 'technical-seo',
  description: 'Flags HTTP 4xx/5xx pages and clearly separates CORS/unreachable browser blocks.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Inspects observed HTTP status codes from crawl results.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'browser-crawl',
  inputSchemaSummary: '{ pages: PageAudit[] }',
  outputSchemaSummary: '{ brokenPages[], blockedCount }',
  limitations: ['Browser CORS blocks are NOT labeled broken links.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/site/detectBrokenLinks.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const brokenPages = (input.pages || [])
        .filter((p) => p.status !== null && p.status >= 400)
        .map((p) => ({ url: p.url, status: p.status, reason: `HTTP ${p.status}` }));
      const blockedCount = (input.pages || []).filter((p) => Boolean(p.fetchError)).length;
      return {
        ok: true,
        data: { brokenPages, blockedCount },
        evidence: [makeEvidence({ sourceType: 'browser-crawl', sourceName: 'detectBrokenLinks', confidence: 0.92, confidenceReason: 'Checked observed HTTP status codes only', rawRef: `${brokenPages.length} HTTP error(s), ${blockedCount} CORS/network blocked`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: `${brokenPages.length} confirmed HTTP error page(s); ${blockedCount} blocked/unverified.`,
        warnings: blockedCount > 0 ? [`${blockedCount} URL(s) could not be checked due to browser CORS or network errors.`] : [],
      };
    });
  },
};
