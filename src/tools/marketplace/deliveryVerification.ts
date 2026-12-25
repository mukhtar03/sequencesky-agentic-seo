import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import { verifyPublishedLink } from '../../audit/crawler';

export const deliveryVerificationTool: ToolDefinition<{ liveArticleUrl: string; targetUrl: string; anchorText?: string }, { delivered: boolean; corsBlocked: boolean; relAttributes: string; summary: string }> = {
  id: 'deliveryVerification',
  name: 'Order Delivery Verification',
  ownerAgent: 'marketplace-ops',
  description: 'Verifies live delivered guest-post URL, target link, anchor, and rel attributes with honest CORS reporting.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Uses live HTML link inspection.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'browser-crawl',
  inputSchemaSummary: '{ liveArticleUrl, targetUrl, anchorText? }',
  outputSchemaSummary: '{ delivered, corsBlocked, relAttributes, summary }',
  limitations: ['CORS-protected articles require pasted HTML or server verification worker.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/marketplace/deliveryVerification.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const r = await verifyPublishedLink(input.liveArticleUrl, input.targetUrl, input.anchorText);
      return {
        ok: !r.corsBlocked,
        data: { delivered: r.verified, corsBlocked: r.corsBlocked, relAttributes: r.relAttributes, summary: r.summary },
        evidence: [makeEvidence({ sourceType: r.corsBlocked ? 'unavailable' : 'browser-crawl', sourceName: 'deliveryVerification', sourceUrl: input.liveArticleUrl, confidence: r.corsBlocked ? 0.1 : 0.94, confidenceReason: r.corsBlocked ? 'CORS blocked browser fetch' : 'Direct live article link check', rawRef: r.summary, projectId: ctx.projectId, affectedEntity: input.liveArticleUrl })],
        summary: r.summary,
        warnings: r.corsBlocked ? ['Blocked by browser CORS policy.'] : [],
      };
    });
  },
};
