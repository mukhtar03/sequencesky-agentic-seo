import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

export const pageSpeedTool: ToolDefinition<{ url: string; apiKey?: string; strategy?: 'mobile' | 'desktop' }, { performanceScore: number | null; lcp?: string; cls?: string; inp?: string; available: boolean }> = {
  id: 'pageSpeed',
  name: 'PageSpeed Insights API',
  ownerAgent: 'performance-learning',
  description: 'Calls Google PageSpeed Insights v5 API for real Core Web Vitals & Lighthouse scores.',
  executionMode: 'server',
  status: 'NEEDS_CONNECTION',
  statusReason: 'Optional PAGESPEED_API_KEY recommended for reliable quota; Lighthouse JSON import works offline.',
  requiredPermissions: ['run:readonly_audit'],
  requiredIntegration: 'conn-psi',
  evidenceType: 'third-party',
  inputSchemaSummary: '{ url, apiKey?, strategy? }',
  outputSchemaSummary: '{ performanceScore, lcp?, cls?, inp?, available }',
  limitations: ['Anonymous PSI quota is strictly rate-limited by Google.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/performance/pageSpeed.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      if (!input.apiKey) {
        return { ok: false, data: { performanceScore: null, available: false }, evidence: [], summary: 'PageSpeed API key not connected. Use Lighthouse JSON Import offline.', warnings: [], needsConnection: 'conn-psi' };
      }
      const endpoint = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(input.url || ctx.projectUrl)}&strategy=${input.strategy || 'mobile'}&key=${encodeURIComponent(input.apiKey)}`;
      const resp = await fetch(endpoint, { signal: ctx.signal });
      if (!resp.ok) return { ok: false, data: { performanceScore: null, available: false }, evidence: [], summary: `PSI HTTP ${resp.status}`, warnings: [], error: `HTTP ${resp.status}` };
      const json = (await resp.json()) as { lighthouseResult?: { categories?: { performance?: { score?: number } }; audits?: Record<string, { displayValue?: string }> } };
      const rawScore = json.lighthouseResult?.categories?.performance?.score;
      const performanceScore = typeof rawScore === 'number' ? Math.round(rawScore * 100) : null;
      const audits = json.lighthouseResult?.audits ?? {};
      return {
        ok: true,
        data: { performanceScore, lcp: audits['largest-contentful-paint']?.displayValue, cls: audits['cumulative-layout-shift']?.displayValue, inp: audits['interaction-to-next-paint']?.displayValue, available: true },
        evidence: [makeEvidence({ sourceType: 'third-party', sourceName: 'Google PageSpeed Insights', sourceUrl: endpoint.split('&key=')[0], confidence: 0.96, confidenceReason: 'Official PSI v5 lab/field response', rawRef: `perf:${performanceScore ?? 'N/A'}`, projectId: ctx.projectId, affectedEntity: input.url || ctx.projectUrl })],
        summary: `PSI Performance score: ${performanceScore ?? 'Unavailable'}`,
        warnings: [],
      };
    });
  },
};
