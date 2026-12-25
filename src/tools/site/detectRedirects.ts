import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import type { PageAudit } from '../../types/domain';

export const detectRedirectsTool: ToolDefinition<{ pages: PageAudit[] }, { redirectHints: Array<{ url: string; canonical: string; reason: string }> }> = {
  id: 'detectRedirects',
  name: 'Detect Redirect & URL Mismatch Hints',
  ownerAgent: 'technical-seo',
  description: 'Identifies canonical/URL mismatches indicative of redirects or trailing-slash/domain drift.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Browser fetch follows redirects transparently; server crawler needed for full 301/302 hop chains.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'heuristic',
  inputSchemaSummary: '{ pages: PageAudit[] }',
  outputSchemaSummary: '{ redirectHints[] }',
  limitations: ['Browser fetch API hides intermediate 301/302 status chains.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/site/detectRedirects.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const redirectHints = (input.pages || [])
        .filter((p) => !p.fetchError && p.canonical && p.canonical.replace(/\/$/, '') !== p.url.replace(/\/$/, ''))
        .map((p) => ({ url: p.url, canonical: p.canonical, reason: 'Canonical differs from crawled URL (possible redirect/duplicate)' }));
      return {
        ok: true,
        data: { redirectHints },
        evidence: [makeEvidence({ sourceType: 'heuristic', sourceName: 'detectRedirects', confidence: 0.72, confidenceReason: 'Inferred from URL vs canonical mismatch; full hop chain needs server crawler', rawRef: `${redirectHints.length} mismatch hint(s)`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: `${redirectHints.length} URL/canonical mismatch hint(s). Full hop chains require server crawler.`,
        warnings: ['Intermediate 301/302 chains are hidden by browser Fetch API.'],
      };
    });
  },
};
