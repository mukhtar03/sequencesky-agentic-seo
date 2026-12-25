import { runWithTiming, type ToolDefinition } from '../contracts';

export const rankTrackingTool: ToolDefinition<{ keywords?: string[]; apiKey?: string }, { positions: unknown[]; available: boolean }> = {
  id: 'rankTracking',
  name: 'Rank Tracking Connector',
  ownerAgent: 'search-intelligence',
  description: 'Tracks rankings strictly via connected GSC average position or licensed third-party API.',
  executionMode: 'server',
  status: 'NEEDS_CONNECTION',
  statusReason: 'Requires GSC OAuth or licensed rank-tracking provider.',
  requiredPermissions: ['run:readonly_audit'],
  requiredIntegration: 'conn-gsc',
  evidenceType: 'first-party',
  inputSchemaSummary: '{ keywords[], apiKey? }',
  outputSchemaSummary: '{ positions[], available }',
  limitations: ['Never scrapes search results or fabricates rank positions.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/search/rankTracking.ts',
  async execute() {
    return runWithTiming(async () => ({
      ok: false,
      data: { positions: [], available: false },
      evidence: [],
      summary: 'Live rank tracking needs GSC OAuth or licensed third-party provider. Use GSC CSV import for average positions today.',
      warnings: ['Unavailable without authorized data source.'],
      needsConnection: 'conn-gsc',
    }));
  },
};
