import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

export const pressReleaseDraftTool: ToolDefinition<{ brand: string; announcement: string; quote?: string; contactEmail?: string }, { draft: string; requiresApproval: true }> = {
  id: 'pressReleaseDraft',
  name: 'Press Release Draft',
  ownerAgent: 'authority-pr',
  description: 'Produces a clean AP-style draft press release held for mandatory human approval.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Draft only — never distributes externally.',
  requiredPermissions: ['run:draft_generation'],
  requiresApproval: true,
  evidenceType: 'heuristic',
  inputSchemaSummary: '{ brand, announcement, quote?, contactEmail? }',
  outputSchemaSummary: '{ draft, requiresApproval: true }',
  limitations: ['Distribution and publication require human approval.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/authority/pressReleaseDraft.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const date = new Date().toISOString().slice(0, 10);
      const draft = `FOR IMMEDIATE RELEASE — ${date}\n\n${input.brand} Announces: ${input.announcement}\n\n${input.brand} today shared details regarding ${input.announcement}. More information and verifiable documentation are available at ${ctx.projectUrl}.\n\n${input.quote ? `"${input.quote}" — Spokesperson, ${input.brand}` : '[Insert approved spokesperson quote]'}\n\nMedia Contact: ${input.contactEmail || '[Add verified press contact email]'}\n\n###`;
      return {
        ok: true,
        data: { draft, requiresApproval: true },
        evidence: [makeEvidence({ sourceType: 'heuristic', sourceName: 'pressReleaseDraft', confidence: 0.85, confidenceReason: 'Draft built solely from supplied fields', rawRef: `PR Draft (${draft.length} chars)`, projectId: ctx.projectId, affectedEntity: input.brand })],
        summary: `Prepared draft press release for ${input.brand} (awaiting approval).`,
        warnings: ['Not distributed — human approval required.'],
        needsApproval: true,
      };
    });
  },
};
