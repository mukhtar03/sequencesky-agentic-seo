import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import type { GscRow, PageAudit } from '../../types/domain';

export const queryPageMapperTool: ToolDefinition<{ rows: GscRow[]; pages: PageAudit[] }, { mappings: Array<{ query: string; matchedUrl: string | null; reason: string; clicks: number; impressions: number }> }> = {
  id: 'queryPageMapper',
  name: 'Query-to-Page Mapper',
  ownerAgent: 'search-intelligence',
  description: 'Maps imported Search Console queries to matching audited page titles/H1s/URLs to spot content gaps.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Matches real GSC rows against audited page inventory.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'heuristic',
  inputSchemaSummary: '{ rows: GscRow[], pages: PageAudit[] }',
  outputSchemaSummary: '{ mappings[] }',
  limitations: ['Heuristic token matching; exact GSC query+page dimension export is more precise.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/search/queryPageMapper.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const ok = (input.pages || []).filter((p) => !p.fetchError);
      const mappings = (input.rows || []).map((row) => {
        const tokens = row.dimension.toLowerCase().split(/\s+/).filter((t) => t.length > 2);
        let best: { url: string; score: number } | null = null;
        for (const p of ok) {
          const hay = `${p.url} ${p.title} ${p.h1s.join(' ')}`.toLowerCase();
          const score = tokens.filter((t) => hay.includes(t)).length;
          if (score > 0 && (!best || score > best.score)) best = { url: p.url, score };
        }
        return {
          query: row.dimension,
          matchedUrl: best?.url ?? null,
          reason: best ? `Matched ${best.score}/${tokens.length} query tokens` : 'No matching audited page found (content gap candidate)',
          clicks: row.clicks,
          impressions: row.impressions,
        };
      });
      return {
        ok: true,
        data: { mappings },
        evidence: [makeEvidence({ sourceType: 'heuristic', sourceName: 'queryPageMapper', confidence: 0.74, confidenceReason: 'Token overlap between imported queries and crawled page metadata', rawRef: `${mappings.filter((m) => m.matchedUrl).length}/${mappings.length} matched`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: `Mapped ${mappings.filter((m) => m.matchedUrl).length}/${mappings.length} queries to existing audited pages.`,
        warnings: [],
      };
    });
  },
};
