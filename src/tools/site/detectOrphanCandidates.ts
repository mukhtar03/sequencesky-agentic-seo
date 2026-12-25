import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import type { PageAudit } from '../../types/domain';

export const detectOrphanCandidatesTool: ToolDefinition<{ pages: PageAudit[]; sitemapUrls?: string[] }, { orphans: string[] }> = {
  id: 'detectOrphanCandidates',
  name: 'Detect Orphan Candidates',
  ownerAgent: 'site-intelligence',
  description: 'Compares sitemap/known URLs against internal link targets to spot potential orphan pages.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Cross-references sitemap URLs and crawled internal links.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'heuristic',
  inputSchemaSummary: '{ pages: PageAudit[], sitemapUrls?: string[] }',
  outputSchemaSummary: '{ orphans[] }',
  limitations: ['Complete orphan detection requires full-site crawl and complete sitemap.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/site/detectOrphanCandidates.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const ok = (input.pages || []).filter((p) => !p.fetchError);
      const linked = new Set<string>();
      for (const p of ok) {
        for (const l of p.links) if (l.internal) linked.add(l.href.replace(/\/$/, ''));
      }
      const candidates = Array.from(new Set([...(input.sitemapUrls ?? []), ...ok.map((p) => p.url)]));
      const orphans = candidates.filter((u) => {
        const clean = u.replace(/\/$/, '');
        return clean !== ctx.projectOrigin.replace(/\/$/, '') && !linked.has(clean);
      });
      return {
        ok: true,
        data: { orphans },
        evidence: [makeEvidence({ sourceType: 'heuristic', sourceName: 'detectOrphanCandidates', confidence: 0.65, confidenceReason: 'Based on bounded crawl scope only', rawRef: `${orphans.length} candidate orphan(s)`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: `${orphans.length} potential orphan URL(s) inside current crawl/sitemap set.`,
        warnings: ['Bounded crawl may miss links from uncrawled pages.'],
      };
    });
  },
};
