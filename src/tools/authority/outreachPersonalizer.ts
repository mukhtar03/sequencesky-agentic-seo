import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

export const outreachPersonalizerTool: ToolDefinition<{ publisherDomain: string; publisherTitle?: string; brandName: string; targetUrl: string; topic: string }, { subject: string; body: string; sent: false }> = {
  id: 'outreachPersonalizer',
  name: 'Outreach Draft Personalizer',
  ownerAgent: 'authority-pr',
  description: 'Builds an evidence-grounded editorial outreach draft — never sends automatically.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Draft-only generation; sending requires email OAuth & human approval.',
  requiredPermissions: ['run:draft_generation'],
  requiresApproval: true,
  evidenceType: 'heuristic',
  inputSchemaSummary: '{ publisherDomain, publisherTitle?, brandName, targetUrl, topic }',
  outputSchemaSummary: '{ subject, body, sent: false }',
  limitations: ['Draft only; mandatory human approval before sending.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/authority/outreachPersonalizer.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const ref = input.publisherTitle ? `your piece "${input.publisherTitle}"` : `your coverage on ${input.publisherDomain}`;
      const subject = `Editorial pitch for ${input.publisherDomain}: ${input.topic}`;
      const body = `Hi ${input.publisherDomain} editorial team,\n\nI came across ${ref} and thought a practical contribution on "${input.topic}" could fit your audience.\n\nI'm reaching out on behalf of ${input.brandName} (${input.targetUrl}). Would you be open to reviewing a concise outline? We are happy to follow your editorial and disclosure guidelines (including rel="sponsored" where applicable).\n\nBest regards,\n[Your Name]`;
      return {
        ok: true,
        data: { subject, body, sent: false },
        evidence: [makeEvidence({ sourceType: 'heuristic', sourceName: 'outreachPersonalizer', confidence: 0.85, confidenceReason: 'Grounded in provided publisher domain/title', rawRef: `Draft:${subject}`, projectId: ctx.projectId, affectedEntity: input.publisherDomain })],
        summary: `Prepared unsent outreach draft for ${input.publisherDomain}.`,
        warnings: ['Held as draft — human approval and email OAuth required to send.'],
        needsApproval: true,
      };
    });
  },
};
