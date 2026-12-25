import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import type { PageAudit } from '../../types/domain';

export const detectInternalLinkIssuesTool: ToolDefinition<{ pages: PageAudit[] }, { weaklyLinked: Array<{ url: string; inbound: number; outbound: number }> }> = {
  id: 'detectInternalLinkIssues',
  name: 'Detect Internal Link Issues',
  ownerAgent: 'technical-seo',
  description: 'Builds internal link graph across crawled pages and surfaces low-inbound pages.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Graph computed from crawled static HTML links.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'browser-crawl',
  inputSchemaSummary: '{ pages: PageAudit[] }',
  outputSchemaSummary: '{ weaklyLinked[] }',
  limitations: ['Scoped only to crawled pages, not entire domain if cap was hit.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/site/detectInternalLinkIssues.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const ok = (input.pages || []).filter((p) => !p.fetchError);
      const inbound = new Map<string, number>();
      ok.forEach((p) => inbound.set(p.url.replace(/\/$/, ''), 0));
      for (const p of ok) {
        for (const l of p.links) {
          if (!l.internal) continue;
          const k = l.href.replace(/\/$/, '');
          if (inbound.has(k) && k !== p.url.replace(/\/$/, '')) inbound.set(k, (inbound.get(k) ?? 0) + 1);
        }
      }
      const weaklyLinked = ok.map((p) => ({ url: p.url, inbound: inbound.get(p.url.replace(/\/$/, '')) ?? 0, outbound: p.internalLinkCount })).filter((x) => x.inbound <= 1);
      return {
        ok: true,
        data: { weaklyLinked },
        evidence: [makeEvidence({ sourceType: 'browser-crawl', sourceName: 'detectInternalLinkIssues', confidence: 0.85, confidenceReason: 'Calculated from crawled internal anchor graph', rawRef: `${weaklyLinked.length}/${ok.length} pages with <=1 inbound internal link`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: `${weaklyLinked.length} page(s) have 0–1 internal links within crawl scope.`,
        warnings: [],
      };
    });
  },
};
