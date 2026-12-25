import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

export const lighthouseImportTool: ToolDefinition<{ jsonText: string }, { performance: number | null; seo: number | null; accessibility: number | null; bestPractices: number | null; finalUrl: string }> = {
  id: 'lighthouseImport',
  name: 'Lighthouse JSON Import',
  ownerAgent: 'performance-learning',
  description: 'Parses real Chrome DevTools Lighthouse JSON reports 100% locally.',
  executionMode: 'import',
  status: 'LOCAL',
  statusReason: 'Offline zero-cost parsing of real Lighthouse reports.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'customer-import',
  inputSchemaSummary: '{ jsonText: string }',
  outputSchemaSummary: '{ performance, seo, accessibility, bestPractices, finalUrl }',
  limitations: ['Lab data reflects the device/network where Lighthouse ran.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/performance/lighthouseImport.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const parsed = JSON.parse(input.jsonText || '{}') as { finalUrl?: string; categories?: Record<string, { score?: number }> };
      const score = (k: string) => (typeof parsed.categories?.[k]?.score === 'number' ? Math.round(parsed.categories[k]!.score! * 100) : null);
      const out = { performance: score('performance'), seo: score('seo'), accessibility: score('accessibility'), bestPractices: score('best-practices'), finalUrl: parsed.finalUrl || ctx.projectUrl };
      return {
        ok: true,
        data: out,
        evidence: [makeEvidence({ sourceType: 'customer-import', sourceName: 'Lighthouse JSON', sourceUrl: out.finalUrl, confidence: 0.96, confidenceReason: 'Exact parsed Lighthouse category scores', rawRef: `Perf:${out.performance} SEO:${out.seo} A11y:${out.accessibility}`, projectId: ctx.projectId, affectedEntity: out.finalUrl })],
        summary: `Lighthouse — Perf: ${out.performance ?? 'N/A'}, SEO: ${out.seo ?? 'N/A'}, A11y: ${out.accessibility ?? 'N/A'}.`,
        warnings: [],
      };
    });
  },
};
