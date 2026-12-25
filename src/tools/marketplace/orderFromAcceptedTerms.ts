import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import type { BuyerBrief, GuestPostOrder } from '../../types/domain';
import { uid } from '../../core/utils';

export const orderFromAcceptedTermsTool: ToolDefinition<{ brief: BuyerBrief; publisherDomain: string; agreedPrice: number | null; liveArticleUrl?: string; approvalGranted: boolean }, GuestPostOrder> = {
  id: 'orderFromAcceptedTerms',
  name: 'Order From Accepted Terms',
  ownerAgent: 'marketplace-ops',
  description: 'Automatically creates a GuestPostOrder directly from an existing brief and accepted terms — zero second form. Requires explicit approval.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Links directly to existing brief & publisher records; enforces approval gate.',
  requiredPermissions: ['execute:commit_spend'],
  requiresApproval: true,
  evidenceType: 'heuristic',
  inputSchemaSummary: '{ brief, publisherDomain, agreedPrice, approvalGranted }',
  outputSchemaSummary: 'GuestPostOrder',
  limitations: ['No live payment processing or release until payment processor is connected.'],
  testRef: 'tests/orchestrator.test.ts',
  sourcePath: 'src/tools/marketplace/orderFromAcceptedTerms.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      if (!input.approvalGranted) {
        return {
          ok: false,
          data: null as unknown as GuestPostOrder,
          evidence: [],
          summary: 'Order creation paused — explicit human approval required to accept terms and commit spend.',
          warnings: ['Approval gate enforced.'],
          needsApproval: true,
        };
      }
      const order: GuestPostOrder = {
        id: uid('ord'),
        projectId: input.brief.projectId,
        briefId: input.brief.id,
        publisherDomain: input.publisherDomain,
        agreedPrice: input.agreedPrice,
        currency: input.brief.currency || 'USD',
        targetUrl: input.brief.targetUrl,
        anchorText: input.brief.anchorText,
        deadline: input.brief.deadline,
        paymentState: 'pending-approval',
        deliveryState: input.liveArticleUrl ? 'published-unverified' : 'drafting',
        liveArticleUrl: input.liveArticleUrl || '',
        createdAt: new Date().toISOString(),
      };
      return {
        ok: true,
        data: order,
        evidence: [makeEvidence({ sourceType: 'heuristic', sourceName: 'orderFromAcceptedTerms', confidence: 1, confidenceReason: 'Created from approved brief & accepted terms without duplicate entry', rawRef: `Order:${order.id} -> ${order.publisherDomain}`, projectId: ctx.projectId, affectedEntity: order.publisherDomain })],
        summary: `Automatically created order ${order.id} for ${order.publisherDomain}.`,
        warnings: ['Payment release remains disabled until processor is connected.'],
      };
    });
  },
};
