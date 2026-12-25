import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

export const contactDiscoveryTool: ToolDefinition<{ html: string; domain: string }, { emails: string[]; mailtoCount: number }> = {
  id: 'contactDiscovery',
  name: 'Public Contact Discovery',
  ownerAgent: 'authority-pr',
  description: 'Extracts publicly listed editorial/business emails from supplied page HTML only.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Regex extraction from supplied HTML; no private scraping.',
  requiredPermissions: ['create:campaign'],
  evidenceType: 'customer-import',
  inputSchemaSummary: '{ html: string, domain: string }',
  outputSchemaSummary: '{ emails[], mailtoCount }',
  limitations: ['Extracts only addresses visibly published in supplied HTML. Verify before outreach.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/authority/contactDiscovery.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const matches = (input.html || '').match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) ?? [];
      const emails = Array.from(new Set(matches.map((m) => m.toLowerCase()))).filter((e) => !/example\.com|png|jpg|svg/.test(e));
      const mailtoCount = ((input.html || '').match(/mailto:/gi) ?? []).length;
      return {
        ok: true,
        data: { emails, mailtoCount },
        evidence: [makeEvidence({ sourceType: 'customer-import', sourceName: 'contactDiscovery', confidence: emails.length ? 0.85 : 0.3, confidenceReason: 'Extracted from public HTML mailto/text', rawRef: `${emails.length} email(s)`, projectId: ctx.projectId, affectedEntity: input.domain })],
        summary: `Found ${emails.length} public contact email(s) on ${input.domain}.`,
        warnings: emails.length ? ['Verify email deliverability before sending.'] : [],
      };
    });
  },
};
