import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import { getState } from '../../core/store';

export const reportingTool: ToolDefinition<{ projectId?: string }, { summary: string; metrics: Record<string, string | number> }> = {
  id: 'reporting',
  name: 'Executive Evidence Digest',
  ownerAgent: 'performance-learning',
  description: 'Compiles a clean workspace progress digest strictly from persisted runs, actions, and imports.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Aggregates real local store state only.',
  requiredPermissions: ['read:project'],
  evidenceType: 'browser-crawl',
  inputSchemaSummary: '{ projectId?: string }',
  outputSchemaSummary: '{ summary, metrics }',
  limitations: ['Shows "Unavailable" wherever connectors are not configured.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/performance/reporting.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const s = getState();
      const pid = input.projectId || ctx.projectId;
      const audits = s.audits.filter((a) => a.projectId === pid);
      const latest = audits[0];
      const actions = s.actions.filter((a) => a.projectId === pid);
      const gsc = s.gscImports.find((g) => g.projectId === pid);
      const metrics: Record<string, string | number> = {
        auditsRun: audits.length,
        latestFindings: latest ? latest.findings.length : 'Unavailable',
        approvedActions: actions.filter((a) => a.status === 'approved' || a.status === 'verified').length,
        pendingApprovals: actions.filter((a) => a.status === 'awaiting_approval').length,
        gscClicks: gsc ? gsc.totalClicks : 'Unavailable',
      };
      return {
        ok: true,
        data: { summary: `Digest compiled: ${audits.length} audit(s), ${metrics.pendingApprovals} pending approval(s), GSC clicks: ${metrics.gscClicks}.`, metrics },
        evidence: [makeEvidence({ sourceType: 'browser-crawl', sourceName: 'reporting', confidence: 1, confidenceReason: 'Aggregated directly from persisted workspace records', rawRef: JSON.stringify(metrics), projectId: pid, affectedEntity: ctx.projectOrigin })],
        summary: `Digest ready (${audits.length} audit run(s)).`,
        warnings: [],
      };
    });
  },
};
