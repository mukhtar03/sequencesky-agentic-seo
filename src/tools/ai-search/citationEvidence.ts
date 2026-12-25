import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

export interface CitationObservation { platform: string; query: string; citedUrl: string; observedAt: string; locale?: string; }

export const citationEvidenceTool: ToolDefinition<{ observations: CitationObservation[] }, { total: number; byPlatform: Record<string, number> }> = {
  id: 'citationEvidence',
  name: 'Citation Evidence Logger',
  ownerAgent: 'ai-search',
  description: 'Aggregates timestamped, verified AI-answer citation observations supplied by customer or licensed API.',
  executionMode: 'import',
  status: 'LOCAL',
  statusReason: 'Stores verified observations only — never model guesses.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'customer-import',
  inputSchemaSummary: '{ observations: CitationObservation[] }',
  outputSchemaSummary: '{ total, byPlatform }',
  limitations: ['AI answers are non-deterministic; single checks are point-in-time observations.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/ai-search/citationEvidence.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const obs = input.observations ?? [];
      const byPlatform: Record<string, number> = {};
      for (const o of obs) byPlatform[o.platform] = (byPlatform[o.platform] ?? 0) + 1;
      return {
        ok: true,
        data: { total: obs.length, byPlatform },
        evidence: [makeEvidence({ sourceType: obs.length ? 'customer-import' : 'unavailable', sourceName: 'citationEvidence', confidence: obs.length ? 0.9 : 0.1, confidenceReason: obs.length ? 'Customer-supplied timestamped observations' : 'No citation observations supplied', rawRef: `${obs.length} observations`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: obs.length ? `Recorded ${obs.length} timestamped citation observation(s).` : 'No verified AI citation observations imported yet.',
        warnings: [],
      };
    });
  },
};
