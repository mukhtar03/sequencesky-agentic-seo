import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import { parseGscCsv } from '../../audit/gscCsv';
import type { GscImport } from '../../types/domain';

export const importGscCsvTool: ToolDefinition<{ csvText: string; filename?: string }, GscImport> = {
  id: 'importGscCsv',
  name: 'Import GSC CSV',
  ownerAgent: 'search-intelligence',
  description: 'Parses Google Search Console Queries or Pages CSV exports locally in browser.',
  executionMode: 'import',
  status: 'LOCAL',
  statusReason: 'Real local CSV parser; zero data leaves device.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'customer-import',
  inputSchemaSummary: '{ csvText: string, filename?: string }',
  outputSchemaSummary: 'GscImport',
  limitations: ['Requires user-exported CSV with Clicks/Impressions columns.'],
  testRef: 'tests/analyzer.test.ts',
  sourcePath: 'src/tools/search/importGscCsv.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const imp = parseGscCsv(input.csvText || '', ctx.projectId, input.filename || 'gsc-export.csv');
      return {
        ok: true,
        data: imp,
        evidence: [makeEvidence({ sourceType: 'customer-import', sourceName: imp.filename, confidence: 1, confidenceReason: 'Direct customer-exported Search Console CSV', rawRef: `${imp.rows.length} rows, ${imp.totalClicks} clicks, ${imp.totalImpressions} impressions`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: `Parsed ${imp.rows.length} rows (${imp.totalClicks} clicks, ${imp.totalImpressions} impressions, ${imp.avgCtr}% CTR).`,
        warnings: [],
      };
    });
  },
};
