import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

export const answerVisibilityImportTool: ToolDefinition<{ csvText: string }, { rows: Array<{ platform: string; query: string; cited: boolean; url: string }>; citationRatePct: number | null }> = {
  id: 'answerVisibilityImport',
  name: 'Answer Visibility CSV Import',
  ownerAgent: 'ai-search',
  description: 'Parses customer-logged AI answer observation CSVs (platform, query, cited, url).',
  executionMode: 'import',
  status: 'LOCAL',
  statusReason: 'Parses real imported observation logs locally.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'customer-import',
  inputSchemaSummary: '{ csvText: string }',
  outputSchemaSummary: '{ rows[], citationRatePct }',
  limitations: ['Observed sample only — never extrapolated as universal AI ranking.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/ai-search/answerVisibilityImport.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const lines = (input.csvText || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const rows = lines.slice(1).map((l) => {
        const c = l.split(',').map((x) => x.trim().replace(/^"|"$/g, ''));
        return { platform: c[0] || 'Unknown', query: c[1] || '', cited: /^(yes|true|1)$/i.test(c[2] || ''), url: c[3] || '' };
      }).filter((r) => r.query);
      const citationRatePct = rows.length ? Math.round((rows.filter((r) => r.cited).length / rows.length) * 100) : null;
      return {
        ok: true,
        data: { rows, citationRatePct },
        evidence: [makeEvidence({ sourceType: rows.length ? 'customer-import' : 'unavailable', sourceName: 'answerVisibilityImport', confidence: rows.length ? 0.9 : 0.1, confidenceReason: 'Customer-logged sample observations', rawRef: `${rows.length} rows, ${citationRatePct ?? 'N/A'}% cited`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: rows.length ? `Imported ${rows.length} AI answer observation(s) (${citationRatePct}% cited in sample).` : 'No valid observation rows found.',
        warnings: ['Point-in-time sample only — AI answers vary by session and location.'],
      };
    });
  },
};
