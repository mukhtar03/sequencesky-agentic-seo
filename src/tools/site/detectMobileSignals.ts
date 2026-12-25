import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import type { PageAudit } from '../../types/domain';

export const detectMobileSignalsTool: ToolDefinition<{ pages: PageAudit[] }, { missingViewport: string[]; checked: number }> = {
  id: 'detectMobileSignals',
  name: 'Detect Mobile Viewport Signals',
  ownerAgent: 'technical-seo',
  description: 'Verifies responsive meta viewport declarations across crawled pages.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Direct HTML meta[name=viewport] check.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'browser-crawl',
  inputSchemaSummary: '{ pages: PageAudit[] }',
  outputSchemaSummary: '{ missingViewport[], checked }',
  limitations: ['Visual tap-target and font-size checks require rendered browser Lighthouse audit.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/site/detectMobileSignals.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const ok = (input.pages || []).filter((p) => !p.fetchError);
      const missingViewport = ok.filter((p) => !p.viewport).map((p) => p.url);
      return {
        ok: true,
        data: { missingViewport, checked: ok.length },
        evidence: [makeEvidence({ sourceType: 'browser-crawl', sourceName: 'detectMobileSignals', confidence: 0.96, confidenceReason: 'Checked viewport meta tag directly', rawRef: `${missingViewport.length}/${ok.length} missing viewport`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: `${missingViewport.length}/${ok.length} page(s) missing mobile viewport tag.`,
        warnings: [],
      };
    });
  },
};
