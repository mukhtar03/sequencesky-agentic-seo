import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import type { GscRow } from '../../types/domain';

export const opportunityScorerTool: ToolDefinition<{ rows: GscRow[] }, { opportunities: Array<{ dimension: string; clicks: number; impressions: number; ctr: number; position: number; score: number; rationale: string }> }> = {
  id: 'opportunityScorer',
  name: 'CTR & Ranking Opportunity Scorer',
  ownerAgent: 'search-intelligence',
  description: 'Highlights high-impression, low-CTR, and striking-distance (position 4–20) rows from imported GSC data.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Transparent formula applied strictly to real imported GSC rows.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'heuristic',
  inputSchemaSummary: '{ rows: GscRow[] }',
  outputSchemaSummary: '{ opportunities[] }',
  limitations: ['Requires real GSC CSV data; returns empty list if none imported (never fabricates rows).'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/search/opportunityScorer.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const opportunities = (input.rows || [])
        .map((r) => {
          const striking = r.position >= 4 && r.position <= 20;
          const lowCtr = r.impressions >= 50 && r.ctr < 3;
          const score = Math.round(r.impressions * (striking ? 1.5 : 1) * (lowCtr ? 1.4 : 0.8) / 10);
          const rationale = striking && lowCtr
            ? 'Striking distance (pos 4–20) + below-3% CTR'
            : striking ? 'Striking distance (pos 4–20)'
              : lowCtr ? 'High impressions with low CTR'
                : 'General visibility row';
          return { ...r, score, rationale };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, 25);
      return {
        ok: true,
        data: { opportunities },
        evidence: [makeEvidence({ sourceType: opportunities.length ? 'heuristic' : 'unavailable', sourceName: 'opportunityScorer', confidence: opportunities.length ? 0.8 : 0.2, confidenceReason: opportunities.length ? 'Transparent impression × position × CTR heuristic' : 'No GSC rows supplied', rawRef: `${opportunities.length} scored rows`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: opportunities.length ? `Identified ${opportunities.length} prioritized search opportunity row(s).` : 'No GSC rows supplied yet — import CSV first.',
        warnings: opportunities.length ? [] : ['Import a Google Search Console CSV to score real opportunities.'],
      };
    });
  },
};
