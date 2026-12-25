import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import { getUnifiedProjectContext } from '../../core/projectContext';
import type { BuyerBrief } from '../../types/domain';
import { uid } from '../../core/utils';

export const briefCompilerTool: ToolDefinition<{ goal: string; projectId?: string; budgetMax?: number | null; geography?: string; anchorText?: string }, BuyerBrief> = {
  id: 'briefCompiler',
  name: 'Automatic Brief Compiler',
  ownerAgent: 'marketplace-ops',
  description: 'Compiles an internal BuyerBrief automatically from project context without asking the user to re-enter known data.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Single data model derivation from project context.',
  requiredPermissions: ['create:campaign'],
  evidenceType: 'heuristic',
  inputSchemaSummary: '{ goal, projectId?, budgetMax?, geography?, anchorText? }',
  outputSchemaSummary: 'BuyerBrief',
  limitations: ['Exclusions and niche derive from existing workspace state.'],
  testRef: 'tests/orchestrator.test.ts',
  sourcePath: 'src/tools/marketplace/briefCompiler.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const pctx = getUnifiedProjectContext(input.projectId || ctx.projectId);
      const brief: BuyerBrief = {
        id: uid('brf'),
        projectId: ctx.projectId,
        clientName: pctx?.project.name || ctx.projectOrigin,
        niche: pctx?.inferredNiche || 'General (inferred)',
        targetUrl: pctx?.primaryTargetUrls[0] || ctx.projectUrl,
        anchorText: input.anchorText || pctx?.project.name.replace(/\s*\(DEMO\)/i, '') || ctx.projectOrigin,
        budgetMax: input.budgetMax ?? 0,
        currency: 'USD',
        geography: input.geography || 'Global',
        deadline: '',
        contentRequirements: input.goal,
        exclusions: (pctx?.excludedDomains ?? []).join(', '),
        status: 'open',
        createdAt: new Date().toISOString(),
      };
      return {
        ok: true,
        data: brief,
        evidence: [makeEvidence({ sourceType: 'heuristic', sourceName: 'briefCompiler', confidence: 0.9, confidenceReason: 'Auto-compiled from shared project context', rawRef: `Brief:${brief.id}`, projectId: ctx.projectId, affectedEntity: brief.targetUrl })],
        summary: `Auto-compiled internal brief for ${brief.clientName} (${brief.niche}).`,
        warnings: brief.budgetMax === 0 ? ['Budget ceiling unset — required before accepting paid placements.'] : [],
      };
    });
  },
};
