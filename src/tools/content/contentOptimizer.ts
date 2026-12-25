import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import type { PageAudit } from '../../types/domain';

export const contentOptimizerTool: ToolDefinition<{ page: PageAudit }, { score: number; suggestions: Array<{ area: string; before: string; afterSuggestion: string }> }> = {
  id: 'contentOptimizer',
  name: 'On-Page Content Optimizer',
  ownerAgent: 'content-intelligence',
  description: 'Proposes exact before/after title, meta description, H1, and depth improvements for a single audited page.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Evidence-grounded on-page inspection.',
  requiredPermissions: ['run:draft_generation'],
  evidenceType: 'heuristic',
  inputSchemaSummary: '{ page: PageAudit }',
  outputSchemaSummary: '{ score, suggestions: [{ area, before, afterSuggestion }] }',
  limitations: ['Score reflects checklist completeness, not Google ranking prediction.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/content/contentOptimizer.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const p = input.page;
      const suggestions: Array<{ area: string; before: string; afterSuggestion: string }> = [];
      let score = 100;
      if (!p.title || p.titleLength < 25) { score -= 20; suggestions.push({ area: 'Title', before: p.title || '(missing)', afterSuggestion: 'Write a unique 35–60 character title naming the main topic + brand.' }); }
      if (!p.metaDescription || p.metaDescriptionLength < 70) { score -= 15; suggestions.push({ area: 'Meta description', before: p.metaDescription || '(missing)', afterSuggestion: 'Add a factual 120–155 character summary with clear user value.' }); }
      if (p.h1s.length !== 1) { score -= 15; suggestions.push({ area: 'H1 heading', before: `${p.h1s.length} H1 tag(s)`, afterSuggestion: 'Use exactly one descriptive <h1> matching primary search intent.' }); }
      if (p.wordCount < 250) { score -= 15; suggestions.push({ area: 'Content depth', before: `${p.wordCount} static words`, afterSuggestion: 'Expand key answers, examples, and FAQs if content is not JS-rendered.' }); }
      if (p.imagesMissingAlt > 0) { score -= 10; suggestions.push({ area: 'Image alt text', before: `${p.imagesMissingAlt} missing alt`, afterSuggestion: 'Add descriptive alt text for meaningful images.' }); }
      if (!p.jsonLdTypes.length) { score -= 10; suggestions.push({ area: 'Structured data', before: 'None detected', afterSuggestion: 'Add valid Schema.org JSON-LD matching visible page content.' }); }
      return {
        ok: true,
        data: { score: Math.max(0, score), suggestions },
        evidence: [makeEvidence({ sourceType: 'heuristic', sourceName: 'contentOptimizer', sourceUrl: p.url, confidence: 0.82, confidenceReason: 'On-page HTML checklist completeness', rawRef: `${suggestions.length} optimization(s), score ${Math.max(0, score)}/100`, projectId: ctx.projectId, affectedEntity: p.url })],
        summary: `Page checklist score ${Math.max(0, score)}/100 with ${suggestions.length} actionable improvement(s).`,
        warnings: ['Checklist score measures HTML hygiene, not guaranteed rankings.'],
      };
    });
  },
};
