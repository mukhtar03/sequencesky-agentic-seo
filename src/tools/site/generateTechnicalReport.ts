import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import { exportAuditCsv, exportAuditHtml, exportAuditJson } from '../../audit/exporter';
import { getState } from '../../core/store';
import type { AuditRun } from '../../types/domain';

export const generateTechnicalReportTool: ToolDefinition<{ run: AuditRun }, { json: string; csv: string; html: string; findingCount: number }> = {
  id: 'generateTechnicalReport',
  name: 'Generate Technical Report',
  ownerAgent: 'technical-seo',
  description: 'Builds synchronized JSON, CSV, and standalone HTML evidence reports from an audit run.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Uses verified exporter matching displayed findings.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'browser-crawl',
  inputSchemaSummary: '{ run: AuditRun }',
  outputSchemaSummary: '{ json, csv, html, findingCount }',
  limitations: ['Includes only evidence observed in the provided AuditRun.'],
  testRef: 'tests/analyzer.test.ts',
  sourcePath: 'src/tools/site/generateTechnicalReport.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const state = getState();
      const project = state.projects.find((p) => p.id === (input.run?.projectId || ctx.projectId)) ?? {
        id: ctx.projectId, name: ctx.projectOrigin, url: ctx.projectUrl, origin: ctx.projectOrigin, isDemo: input.run.isDemo, niche: '', notes: '', createdAt: new Date().toISOString(),
        scope: { sameOriginOnly: true, maxPages: input.run.maxPages, delayMs: 500, respectRobots: true, includeSubpaths: '', scopeConfirmedAt: new Date().toISOString() },
      };
      const json = exportAuditJson(project, input.run, state.actions);
      const csv = exportAuditCsv(input.run);
      const html = exportAuditHtml(project, input.run, state.actions);
      return {
        ok: true,
        data: { json, csv, html, findingCount: input.run.findings.length },
        evidence: [makeEvidence({ sourceType: input.run.isDemo ? 'heuristic' : 'browser-crawl', sourceName: 'generateTechnicalReport', confidence: 1, confidenceReason: 'Exact serialization of audit run findings', rawRef: `JSON:${json.length}b CSV:${csv.length}b HTML:${html.length}b`, projectId: ctx.projectId, affectedEntity: project.origin })],
        summary: `Generated JSON, CSV, and HTML reports (${input.run.findings.length} findings).`,
        warnings: [],
      };
    });
  },
};
