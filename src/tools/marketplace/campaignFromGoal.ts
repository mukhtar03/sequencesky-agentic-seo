import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import { getUnifiedProjectContext } from '../../core/projectContext';
import { uid } from '../../core/utils';

export interface CompiledCampaign {
  id: string;
  goal: string;
  niche: string;
  nicheSource: 'user-provided' | 'inferred';
  targetUrl: string;
  budgetMax: number | null;
  geography: string;
  anchorText: string;
  exclusions: string[];
  missingEssentials: string[];
  stage: string;
}

export const campaignFromGoalTool: ToolDefinition<{ goal: string; projectId?: string; budgetMax?: number | null; geography?: string }, CompiledCampaign> = {
  id: 'campaignFromGoal',
  name: 'Campaign From Natural-Language Goal',
  ownerAgent: 'marketplace-ops',
  description: 'Parses one natural-language guest-post/PR goal into a unified campaign object using project context — zero duplicate forms.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Automatically inherits site niche, URLs, and exclusions from project context.',
  requiredPermissions: ['create:campaign'],
  evidenceType: 'heuristic',
  inputSchemaSummary: '{ goal: string, projectId?, budgetMax?, geography? }',
  outputSchemaSummary: 'CompiledCampaign',
  limitations: ['Asks for budget ceiling before any financial commitment.'],
  testRef: 'tests/orchestrator.test.ts',
  sourcePath: 'src/tools/marketplace/campaignFromGoal.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const pctx = getUnifiedProjectContext(input.projectId || ctx.projectId);
      const goal = (input.goal || '').trim();
      const budgetMatch = goal.match(/(?:\$|USD\s?|budget\s*(?:of\s*)?)(\d{2,6})/i);
      const budgetMax = input.budgetMax ?? (budgetMatch ? Number(budgetMatch[1]) : null);
      const geoMatch = goal.match(/\b(US|USA|UK|India|Canada|Australia|Europe|Global)\b/i);
      const geography = input.geography || (geoMatch ? geoMatch[1] : 'Not specified');
      const urlMatch = goal.match(/https?:\/\/[^\s,]+/i);
      const targetUrl = urlMatch ? urlMatch[0] : pctx?.primaryTargetUrls[0] || ctx.projectUrl;
      const missingEssentials: string[] = [];
      if (budgetMax === null) missingEssentials.push('Budget ceiling (required before financial commitments)');
      if (!geoMatch && !input.geography) missingEssentials.push('Target geography/language (optional)');

      const campaign: CompiledCampaign = {
        id: uid('cmp'),
        goal,
        niche: pctx?.inferredNiche || 'General Web Business (inferred)',
        nicheSource: pctx?.nicheSource || 'inferred',
        targetUrl,
        budgetMax,
        geography,
        anchorText: pctx?.project.name.replace(/\s*\(DEMO\)/i, '') || 'brand anchor',
        exclusions: pctx?.excludedDomains ?? [],
        missingEssentials,
        stage: 'Understanding goal',
      };
      return {
        ok: true,
        data: campaign,
        evidence: [makeEvidence({ sourceType: 'heuristic', sourceName: 'campaignFromGoal', confidence: 0.88, confidenceReason: 'Derived automatically from project context + natural-language goal', rawRef: `Campaign:${campaign.id} niche:${campaign.niche}`, projectId: ctx.projectId, affectedEntity: targetUrl })],
        summary: `Compiled campaign "${campaign.id}" for ${campaign.niche}${budgetMax ? ` (budget ceiling $${budgetMax})` : ' (budget not set yet)'}.`,
        warnings: missingEssentials.length ? [`Missing essentials: ${missingEssentials.join(', ')}`] : [],
      };
    });
  },
};
