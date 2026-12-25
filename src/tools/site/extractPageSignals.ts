import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import { analyzeHtmlPage } from '../../audit/analyzer';
import type { PageAudit } from '../../types/domain';

export const extractPageSignalsTool: ToolDefinition<{ url: string; html: string; status?: number }, PageAudit> = {
  id: 'extractPageSignals',
  name: 'Extract Page Signals',
  ownerAgent: 'site-intelligence',
  description: 'Extracts title, meta description, canonical, robots, headings, links, images, Open Graph, and JSON-LD from HTML.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Uses pure static HTML parser identical to Web Worker engine.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'browser-crawl',
  inputSchemaSummary: '{ url: string, html: string, status?: number }',
  outputSchemaSummary: 'PageAudit',
  limitations: ['Parses static HTML only; client-side rendered DOM is not executed.'],
  testRef: 'tests/analyzer.test.ts',
  sourcePath: 'src/tools/site/extractPageSignals.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const page = analyzeHtmlPage({ url: input.url || ctx.projectUrl, html: input.html || '', status: input.status ?? 200, source: 'browser-crawl' });
      return {
        ok: true,
        data: page,
        evidence: [makeEvidence({ sourceType: 'browser-crawl', sourceName: 'extractPageSignals', sourceUrl: page.url, confidence: 0.96, confidenceReason: 'Direct HTML parsing', rawRef: `title:${page.titleLength}c h1:${page.h1s.length} words:${page.wordCount} ld:${page.jsonLdTypes.length}`, projectId: ctx.projectId, affectedEntity: page.url })],
        summary: `Parsed "${page.title || '(no title)'}" — ${page.wordCount} words, ${page.h1s.length} H1, ${page.links.length} links.`,
        warnings: page.wordCount < 100 ? ['Low raw-HTML word count; may be JS-rendered or thin.'] : [],
      };
    });
  },
};
