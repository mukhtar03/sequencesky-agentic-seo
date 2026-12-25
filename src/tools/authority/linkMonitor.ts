import { runWithTiming, type ToolDefinition } from '../contracts';

export const linkMonitorTool: ToolDefinition<{ liveUrls?: string[] }, { monitoredCount: number; scheduled: boolean }> = {
  id: 'linkMonitor',
  name: 'Placement Link Monitor',
  ownerAgent: 'authority-pr',
  description: 'Schedules recurring re-checks of verified placements to detect removed links or rel-attribute changes.',
  executionMode: 'background',
  status: 'NEEDS_CONNECTION',
  statusReason: 'Recurring background monitoring requires deployed server scheduler.',
  requiredPermissions: ['run:readonly_audit'],
  requiredIntegration: 'backend-api',
  evidenceType: 'browser-crawl',
  inputSchemaSummary: '{ liveUrls[] }',
  outputSchemaSummary: '{ monitoredCount, scheduled }',
  limitations: ['Browser tabs cannot guarantee 24/7 background monitoring.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/authority/linkMonitor.ts',
  async execute(input) {
    return runWithTiming(async () => ({
      ok: true,
      data: { monitoredCount: input.liveUrls?.length ?? 0, scheduled: false },
      evidence: [],
      summary: `${input.liveUrls?.length ?? 0} URL(s) queued for manual re-verification. Automated cron requires backend deployment.`,
      warnings: ['Deploy backend scheduler for continuous link monitoring.'],
      needsConnection: 'backend-api',
    }));
  },
};
