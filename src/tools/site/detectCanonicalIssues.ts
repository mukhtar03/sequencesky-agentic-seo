import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import type { PageAudit } from '../../types/domain';

export const detectCanonicalIssuesTool: ToolDefinition<{ pages: PageAudit[] }, { missing: string[]; crossDomain: Array<{ url: string; canonical: string }> }> = {
  id: 'detectCanonicalIssues',
  name: 'Detect Canonical Issues',
  ownerAgent: 'technical-seo',
  description: 'Detects missing or cross-domain canonical tags across audited pages.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Deterministic canonical URL validation.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'browser-crawl',
  inputSchemaSummary: '{ pages: PageAudit[] }',
  outputSchemaSummary: '{ missing[], crossDomain[] }',
  limitations: ['Canonicals are hints; syndicated content may legitimately point cross-domain.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/site/detectCanonicalIssues.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const ok = (input.pages || []).filter((p) => !p.fetchError);
      const missing = ok.filter((p) => !p.canonical).map((p) => p.url);
      const crossDomain: Array<{ url: string; canonical: string }> = [];
      for (const p of ok) {
        if (!p.canonical) continue;
        try {
          if (new URL(p.canonical, p.url).origin !== new URL(p.url).origin) crossDomain.push({ url: p.url, canonical: p.canonical });
        } catch {
          crossDomain.push({ url: p.url, canonical: p.canonical });
        }
      }
      return {
        ok: true,
        data: { missing, crossDomain },
        evidence: [makeEvidence({ sourceType: 'browser-crawl', sourceName: 'detectCanonicalIssues', confidence: 0.96, confidenceReason: 'Exact canonical link inspection', rawRef: `missing:${missing.length} crossDomain:${crossDomain.length}`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: `${missing.length} missing canonical(s), ${crossDomain.length} cross-domain/invalid.`,
        warnings: crossDomain.length ? ['Verify cross-domain canonicals are intentional.'] : [],
      };
    });
  },
};
