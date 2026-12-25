import { runWithTiming, type ToolDefinition } from '../contracts';

export const scheduledChecksTool: ToolDefinition<{ cadence?: 'daily' | 'weekly' | 'monthly' }, { scheduled: boolean; cadence: string }> = {
  id: 'scheduledChecks',
  name: 'Scheduled Audit Checks',
  ownerAgent: 'performance-learning',
  description: 'Registers recurring bounded checks on the backend job scheduler.',
  executionMode: 'background',
  status: 'NEEDS_CONNECTION',
  statusReason: 'Requires deployed backend scheduler/cron worker.',
  requiredPermissions: ['manage:workspace'],
  requiredIntegration: 'backend-api',
  evidenceType: 'unavailable',
  inputSchemaSummary: '{ cadence: daily|weekly|monthly }',
  outputSchemaSummary: '{ scheduled, cadence }',
  limitations: ['Browser tabs cannot run scheduled jobs when closed.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/performance/scheduledChecks.ts',
  async execute(input) {
    return runWithTiming(async () => ({
      ok: false,
      data: { scheduled: false, cadence: input.cadence ?? 'weekly' },
      evidence: [],
      summary: 'Automated schedules require the deployed backend worker.',
      warnings: [],
      needsConnection: 'backend-api',
    }));
  },
};
