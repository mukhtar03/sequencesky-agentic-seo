import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import type { PageAudit } from '../../types/domain';

export const detectIndexabilityTool: ToolDefinition<{ pages: PageAudit[] }, { indexable: number; nonIndexable: Array<{ url: string; reason: string }> }> = {
  id: 'detectIndexability',
  name: 'Detect Indexability',
  ownerAgent: 'technical-seo',
  description: 'Identifies indexable vs non-indexable pages based on HTTP status and meta robots directives.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Direct status and meta robots inspection.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'browser-crawl',
  inputSchemaSummary: '{ pages: PageAudit[] }',
  outputSchemaSummary: '{ indexable, nonIndexable[] }',
  limitations: ['X-Robots-Tag HTTP headers are only visible when server exposes them or via backend crawler.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/site/detectIndexability.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const ok = (input.pages || []).filter((p) => !p.fetchError);
      const indexable = ok.filter((p) => p.indexable).length;
      const nonIndexable = ok.filter((p) => !p.indexable).map((p) => ({ url: p.url, reason: p.noindexReason || 'noindex/error' }));
      return {
        ok: true,
        data: { indexable, nonIndexable },
        evidence: [makeEvidence({ sourceType: 'browser-crawl', sourceName: 'detectIndexability', confidence: 0.94, confidenceReason: 'Checked HTML meta robots and HTTP status', rawRef: `${indexable}/${ok.length} indexable`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: `${indexable}/${ok.length} audited pages are indexable; ${nonIndexable.length} blocked/noindex.`,
        warnings: nonIndexable.length ? ['Confirm noindex pages are intentionally excluded.'] : [],
      };
    });
  },
};
