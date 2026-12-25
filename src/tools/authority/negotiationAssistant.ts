import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

export const negotiationAssistantTool: ToolDefinition<{ quotedPrice: number; budgetMax: number; publisherDomain: string }, { withinBudget: boolean; suggestedCounter: number | null; proposal: string }> = {
  id: 'negotiationAssistant',
  name: 'Negotiation Assistant',
  ownerAgent: 'authority-pr',
  description: 'Proposes counteroffer or acceptance strictly within customer-defined budget ceiling — NEVER commits spend automatically.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Bounded calculation + approval gate.',
  requiredPermissions: ['create:campaign'],
  requiresApproval: true,
  evidenceType: 'heuristic',
  inputSchemaSummary: '{ quotedPrice, budgetMax, publisherDomain }',
  outputSchemaSummary: '{ withinBudget, suggestedCounter, proposal }',
  limitations: ['Proposal only; accepting terms or spending money ALWAYS requires human approval.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/authority/negotiationAssistant.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const withinBudget = input.quotedPrice <= input.budgetMax;
      const suggestedCounter = withinBudget ? input.quotedPrice : Math.round(input.budgetMax * 0.9);
      const proposal = withinBudget
        ? `Quoted $${input.quotedPrice} is within your $${input.budgetMax} ceiling. Recommend human review before accepting terms with ${input.publisherDomain}.`
        : `Quoted $${input.quotedPrice} exceeds your $${input.budgetMax} ceiling. Proposed counteroffer: $${suggestedCounter} (requires human approval before sending).`;
      return {
        ok: true,
        data: { withinBudget, suggestedCounter, proposal },
        evidence: [makeEvidence({ sourceType: 'heuristic', sourceName: 'negotiationAssistant', confidence: 0.9, confidenceReason: 'Arithmetic comparison against approved budget ceiling', rawRef: `quoted:${input.quotedPrice} max:${input.budgetMax}`, projectId: ctx.projectId, affectedEntity: input.publisherDomain })],
        summary: proposal,
        warnings: ['Financial commitment requires explicit human approval.'],
        needsApproval: true,
      };
    });
  },
};
