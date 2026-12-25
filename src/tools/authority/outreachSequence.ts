import { runWithTiming, type ToolDefinition } from '../contracts';

export const outreachSequenceTool: ToolDefinition<{ recipientEmail?: string; steps?: number }, { queued: boolean; reason: string }> = {
  id: 'outreachSequence',
  name: 'Outreach Sequence Sender',
  ownerAgent: 'authority-pr',
  description: 'Schedules approved outreach sequences via connected Gmail/Microsoft 365 OAuth.',
  executionMode: 'server',
  status: 'NEEDS_CONNECTION',
  statusReason: 'Requires Email OAuth connection and explicit human approval per send.',
  requiredPermissions: ['execute:send_email'],
  requiredIntegration: 'conn-email',
  requiresApproval: true,
  evidenceType: 'first-party',
  inputSchemaSummary: '{ recipientEmail, steps? }',
  outputSchemaSummary: '{ queued, reason }',
  limitations: ['Sending is blocked without Email OAuth, suppression check, and human approval.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/authority/outreachSequence.ts',
  async execute() {
    return runWithTiming(async () => ({
      ok: false,
      data: { queued: false, reason: 'Email OAuth not connected and human approval gate active.' },
      evidence: [],
      summary: 'Outreach sending blocked — connect Email OAuth and approve each send first.',
      warnings: ['Zero emails sent.'],
      needsConnection: 'conn-email',
      needsApproval: true,
    }));
  },
};
