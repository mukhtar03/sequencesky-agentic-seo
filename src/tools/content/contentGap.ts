import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import type { GscRow, PageAudit } from '../../types/domain';

export const contentGapTool: ToolDefinition<{ queries: GscRow[]; pages: PageAudit[] }, { gaps: Array<{ query: string; impressions: number; clicks: number; suggestedAction: string }> }> = {
  id: 'contentGap',
  name: 'Content Gap Analyzer',
  ownerAgent: 'content-intelligence',
  description: 'Identifies real imported GSC queries that have no strongly matching audited page.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Cross-references real GSC CSV rows against crawled page titles/H1s.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'heuristic',
  inputSchemaSummary: '{ queries: GscRow[], pages: PageAudit[] }',
  outputSchemaSummary: '{ gaps[] }',
  limitations: ['Requires imported GSC data to detect real demand gaps.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/content/contentGap.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const ok = (input.pages || []).filter((p) => !p.fetchError);
      const gaps = (input.queries || [])
        .filter((q) => {
          const tokens = q.dimension.toLowerCase().split(/\s+/).filter((t) => t.length > 3);
          if (!tokens.length) return false;
          const covered = ok.some((p) => {
            const hay = `${p.url} ${p.title} ${p.h1s.join(' ')}`.toLowerCase();
            return tokens.filter((t) => hay.includes(t)).length >= Math.ceil(tokens.length * 0.6);
          });
          return !covered;
        })
        .sort((a, b) => b.impressions - a.impressions)
        .slice(0, 20)
        .map((q) => ({ query: q.dimension, impressions: q.impressions, clicks: q.clicks, suggestedAction: `Create or expand a dedicated section answering "${q.dimension}".` }));
      return {
        ok: true,
        data: { gaps },
        evidence: [makeEvidence({ sourceType: input.queries?.length ? 'heuristic' : 'unavailable', sourceName: 'contentGap', confidence: input.queries?.length ? 0.75 : 0.2, confidenceReason: 'Overlap analysis between GSC demand and audited metadata', rawRef: `${gaps.length} gap(s) found`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: input.queries?.length ? `Found ${gaps.length} potential content gap(s).` : 'No GSC query rows available — import CSV to detect real gaps.',
        warnings: [],
      };
    });
  },
};
