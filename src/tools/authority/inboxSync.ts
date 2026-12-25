import { runWithTiming, type ToolDefinition } from '../contracts';

export const inboxSyncTool: ToolDefinition<{ accessToken?: string }, { messages: unknown[]; connected: boolean }> = {
  id: 'inboxSync',
  name: 'Inbox Sync (OAuth)',
  ownerAgent: 'authority-pr',
  description: 'Syncs publisher replies via authorized Gmail or Microsoft 365 OAuth.',
  executionMode: 'server',
  status: 'NEEDS_CONNECTION',
  statusReason: 'Requires Gmail/Microsoft 365 OAuth connection.',
  requiredPermissions: ['create:campaign'],
  requiredIntegration: 'conn-email',
  evidenceType: 'first-party',
  inputSchemaSummary: '{ accessToken? }',
  outputSchemaSummary: '{ messages[], connected }',
  limitations: ['mailto: is NOT an inbox integration; real OAuth required.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/authority/inboxSync.ts',
  async execute(input) {
    return runWithTiming(async () => ({
      ok: false,
      data: { messages: [], connected: Boolean(input.accessToken) },
      evidence: [],
      summary: 'Email inbox OAuth not connected. Log inbound replies manually or connect Email OAuth.',
      warnings: [],
      needsConnection: 'conn-email',
    }));
  },
};
