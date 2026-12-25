import { invokeTool } from '../../tools/registry';
import { addBuyerBrief } from '../../core/store';
import type { BuyerBrief } from '../../types/domain';
import type { CompiledCampaign } from '../../tools/marketplace/campaignFromGoal';
import type { AgentDefinition, AgentToolTrace } from '../contracts';

export const marketplaceOpsAgent: AgentDefinition = {
  id: 'marketplace-ops',
  name: 'Marketplace Operations Agent',
  shortName: 'Marketplace Ops',
  description: 'Turns one natural-language goal into a linked campaign and internal buyer brief automatically — zero duplicate data entry.',
  allowedTools: ['campaignFromGoal', 'briefCompiler', 'campaignTimeline', 'orderFromAcceptedTerms', 'deliveryVerification'],
  async run({ ctx, shared, goal, extra }) {
    const toolCalls: AgentToolTrace[] = [];
    const evidence = [];

    const compiled = await invokeTool<{ goal: string; projectId: string; budgetMax?: number | null; geography?: string }, CompiledCampaign>('campaignFromGoal', {
      goal,
      projectId: ctx.projectId,
      budgetMax: typeof extra?.budgetMax === 'number' ? extra.budgetMax : null,
      geography: typeof extra?.geography === 'string' ? extra.geography : undefined,
    }, ctx);
    toolCalls.push({ toolId: 'campaignFromGoal', ok: compiled.ok, summary: compiled.summary, latencyMs: compiled.latencyMs });
    evidence.push(...compiled.evidence);

    const briefRes = await invokeTool<unknown, BuyerBrief>('briefCompiler', {
      goal,
      projectId: ctx.projectId,
      budgetMax: compiled.data?.budgetMax ?? null,
      geography: compiled.data?.geography,
      anchorText: compiled.data?.anchorText,
    }, ctx);
    toolCalls.push({ toolId: 'briefCompiler', ok: briefRes.ok, summary: briefRes.summary, latencyMs: briefRes.latencyMs });
    evidence.push(...briefRes.evidence);

    if (briefRes.ok && briefRes.data) {
      addBuyerBrief(briefRes.data);
      shared.compiledCampaign = compiled.data;
      shared.compiledBrief = briefRes.data;
    }

    const timeline = await invokeTool('campaignTimeline', { currentStage: 'Discovering prospects' }, ctx);
    toolCalls.push({ toolId: 'campaignTimeline', ok: timeline.ok, summary: timeline.summary, latencyMs: timeline.latencyMs });
    evidence.push(...timeline.evidence);

    return {
      department: 'marketplace-ops',
      agentName: this.name,
      ok: compiled.ok && briefRes.ok,
      summary: `Campaign & internal brief auto-created from goal (${compiled.data?.niche ?? 'inferred'}).`,
      outputs: { campaign: compiled.data, brief: briefRes.data, timeline: timeline.data },
      evidence,
      toolCalls,
      blockers: compiled.data?.missingEssentials ?? [],
    };
  },
};
