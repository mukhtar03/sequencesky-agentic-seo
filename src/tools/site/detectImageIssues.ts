import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import type { PageAudit } from '../../types/domain';

export const detectImageIssuesTool: ToolDefinition<{ pages: PageAudit[] }, { totalImages: number; missingAlt: number; affectedPages: Array<{ url: string; missing: number }> }> = {
  id: 'detectImageIssues',
  name: 'Detect Image & Alt Issues',
  ownerAgent: 'content-intelligence',
  description: 'Audits image tags for missing alt attributes across crawled pages.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Deterministic <img> alt attribute check.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'browser-crawl',
  inputSchemaSummary: '{ pages: PageAudit[] }',
  outputSchemaSummary: '{ totalImages, missingAlt, affectedPages[] }',
  limitations: ['Cannot distinguish decorative icons from content images automatically.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/site/detectImageIssues.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const ok = (input.pages || []).filter((p) => !p.fetchError);
      const totalImages = ok.reduce((s, p) => s + p.images.length, 0);
      const missingAlt = ok.reduce((s, p) => s + p.imagesMissingAlt, 0);
      const affectedPages = ok.filter((p) => p.imagesMissingAlt > 0).map((p) => ({ url: p.url, missing: p.imagesMissingAlt }));
      return {
        ok: true,
        data: { totalImages, missingAlt, affectedPages },
        evidence: [makeEvidence({ sourceType: 'browser-crawl', sourceName: 'detectImageIssues', confidence: 0.96, confidenceReason: 'Checked <img> alt attributes in HTML', rawRef: `${missingAlt}/${totalImages} images missing alt`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: `${missingAlt} of ${totalImages} image(s) missing alt text across ${affectedPages.length} page(s).`,
        warnings: [],
      };
    });
  },
};
