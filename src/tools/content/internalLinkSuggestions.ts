import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import type { PageAudit } from '../../types/domain';

export const internalLinkSuggestionsTool: ToolDefinition<{ pages: PageAudit[] }, { suggestions: Array<{ fromUrl: string; toUrl: string; sharedTerms: string[]; suggestedAnchor: string }> }> = {
  id: 'internalLinkSuggestions',
  name: 'Internal Link Suggester',
  ownerAgent: 'content-intelligence',
  description: 'Suggests missing internal links between audited pages sharing meaningful topic terms.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Matches page title/H1 tokens while excluding already-linked pairs.',
  requiredPermissions: ['run:draft_generation'],
  evidenceType: 'heuristic',
  inputSchemaSummary: '{ pages: PageAudit[] }',
  outputSchemaSummary: '{ suggestions: [{ fromUrl, toUrl, sharedTerms[], suggestedAnchor }] }',
  limitations: ['Editorial review required to confirm natural anchor context.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/content/internalLinkSuggestions.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const ok = (input.pages || []).filter((p) => !p.fetchError);
      const tokenize = (p: PageAudit) => new Set(`${p.title} ${p.h1s.join(' ')}`.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter((w) => w.length > 3));
      const suggestions: Array<{ fromUrl: string; toUrl: string; sharedTerms: string[]; suggestedAnchor: string }> = [];
      for (const src of ok) {
        const linked = new Set(src.links.filter((l) => l.internal).map((l) => l.href.replace(/\/$/, '')));
        const st = tokenize(src);
        for (const dst of ok) {
          if (src.url === dst.url || linked.has(dst.url.replace(/\/$/, ''))) continue;
          const dt = tokenize(dst);
          const shared = Array.from(st).filter((t) => dt.has(t));
          if (shared.length >= 1) {
            suggestions.push({ fromUrl: src.url, toUrl: dst.url, sharedTerms: shared.slice(0, 4), suggestedAnchor: dst.h1s[0] || dst.title || shared[0] });
          }
        }
      }
      return {
        ok: true,
        data: { suggestions: suggestions.slice(0, 20) },
        evidence: [makeEvidence({ sourceType: 'heuristic', sourceName: 'internalLinkSuggestions', confidence: 0.72, confidenceReason: 'Shared metadata token match between unlinked crawled pages', rawRef: `${suggestions.length} candidate link(s)`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: `Generated ${Math.min(20, suggestions.length)} internal-link candidate(s).`,
        warnings: [],
      };
    });
  },
};
