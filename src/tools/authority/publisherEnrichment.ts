import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import { analyzeHtmlPage } from '../../audit/analyzer';

export const publisherEnrichmentTool: ToolDefinition<{ domain: string; html?: string }, { domain: string; title: string; outboundLinks: number; sponsoredLinks: number; hasContactHint: boolean; source: string }> = {
  id: 'publisherEnrichment',
  name: 'Publisher Page Enrichment',
  ownerAgent: 'authority-pr',
  description: 'Extracts editorial title, outbound link counts, sponsored/nofollow disclosures, and contact hints from supplied or CORS-accessible publisher HTML.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Parses real HTML only; reports CORS blocks honestly.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'browser-crawl',
  inputSchemaSummary: '{ domain, html? }',
  outputSchemaSummary: '{ domain, title, outboundLinks, sponsoredLinks, hasContactHint }',
  limitations: ['Cannot retrieve DR/traffic without paid third-party provider.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/authority/publisherEnrichment.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      let html = input.html || '';
      const url = `https://${input.domain.replace(/^https?:\/\//i, '')}`;
      if (!html) {
        try {
          const resp = await fetch(url, { mode: 'cors', credentials: 'omit', signal: ctx.signal });
          if (resp.ok) html = await resp.text();
        } catch {
          return { ok: false, data: { domain: input.domain, title: '', outboundLinks: 0, sponsoredLinks: 0, hasContactHint: false, source: 'cors-blocked' }, evidence: [], summary: `${input.domain} blocked by browser CORS; paste HTML or use server crawler.`, warnings: ['CORS blocked'], needsConnection: 'backend-api' };
        }
      }
      const p = analyzeHtmlPage({ url, html, status: 200, source: input.html ? 'customer-import' : 'browser-crawl' });
      const sponsoredLinks = p.links.filter((l) => l.sponsored || l.nofollow).length;
      const hasContactHint = /mailto:|contact|editor|write-for-us/i.test(html);
      return {
        ok: true,
        data: { domain: input.domain, title: p.title, outboundLinks: p.externalLinkCount, sponsoredLinks, hasContactHint, source: input.html ? 'customer-import' : 'browser-crawl' },
        evidence: [makeEvidence({ sourceType: input.html ? 'customer-import' : 'browser-crawl', sourceName: 'publisherEnrichment', sourceUrl: url, confidence: 0.85, confidenceReason: 'Direct HTML enrichment', rawRef: `extLinks:${p.externalLinkCount} sponsored:${sponsoredLinks}`, projectId: ctx.projectId, affectedEntity: input.domain })],
        summary: `Enriched ${input.domain}: ${p.externalLinkCount} external link(s), ${sponsoredLinks} nofollow/sponsored, contact hint: ${hasContactHint ? 'yes' : 'no'}.`,
        warnings: [],
      };
    });
  },
};
