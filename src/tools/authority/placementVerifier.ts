import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import { verifyPublishedLink } from '../../audit/crawler';

export const placementVerifierTool: ToolDefinition<{ liveArticleUrl: string; targetUrl: string; anchorText?: string }, { verified: boolean; corsBlocked: boolean; status: number | null; foundLink: boolean; anchorMatch: boolean; relAttributes: string; summary: string }> = {
  id: 'placementVerifier',
  name: 'Placement Link Verifier',
  ownerAgent: 'authority-pr',
  description: 'Checks live published URL for target link presence, anchor match, HTTP status, and rel="sponsored/nofollow" attributes.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Real browser fetch check; reports CORS blocks honestly.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'browser-crawl',
  inputSchemaSummary: '{ liveArticleUrl, targetUrl, anchorText? }',
  outputSchemaSummary: '{ verified, corsBlocked, status, foundLink, anchorMatch, relAttributes, summary }',
  limitations: ['CORS-protected publishers need pasted HTML or backend verification worker.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/authority/placementVerifier.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const res = await verifyPublishedLink(input.liveArticleUrl, input.targetUrl, input.anchorText);
      return {
        ok: !res.corsBlocked,
        data: res,
        evidence: [makeEvidence({ sourceType: res.corsBlocked ? 'unavailable' : 'browser-crawl', sourceName: 'placementVerifier', sourceUrl: input.liveArticleUrl, confidence: res.corsBlocked ? 0.1 : 0.94, confidenceReason: res.corsBlocked ? 'CORS blocked live browser fetch' : 'Direct HTML link inspection', rawRef: res.summary, projectId: ctx.projectId, affectedEntity: input.liveArticleUrl })],
        summary: res.summary,
        warnings: res.corsBlocked ? ['CORS prevented browser read; verify manually or via server worker.'] : [],
      };
    });
  },
};
