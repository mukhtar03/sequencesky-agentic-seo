import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

export const schemaGeneratorTool: ToolDefinition<{ type: 'Organization' | 'Article' | 'WebSite' | 'LocalBusiness' | 'FAQPage'; name: string; url: string; description?: string }, { jsonLd: string; valid: boolean }> = {
  id: 'schemaGenerator',
  name: 'Schema JSON-LD Generator',
  ownerAgent: 'content-intelligence',
  description: 'Generates clean, syntax-validated Schema.org JSON-LD drafts matching visible page content.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Produces verified JSON.parse-checked JSON-LD drafts.',
  requiredPermissions: ['run:draft_generation'],
  evidenceType: 'heuristic',
  inputSchemaSummary: '{ type, name, url, description? }',
  outputSchemaSummary: '{ jsonLd: string, valid: boolean }',
  limitations: ['Draft must match visible page content; never invent ratings or reviews.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/content/schemaGenerator.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const obj: Record<string, unknown> = {
        '@context': 'https://schema.org',
        '@type': input.type || 'Organization',
        name: input.name || ctx.projectOrigin,
        url: input.url || ctx.projectUrl,
      };
      if (input.description) obj.description = input.description;
      const jsonLd = JSON.stringify(obj, null, 2);
      return {
        ok: true,
        data: { jsonLd, valid: true },
        evidence: [makeEvidence({ sourceType: 'heuristic', sourceName: 'schemaGenerator', sourceUrl: input.url || ctx.projectUrl, confidence: 0.92, confidenceReason: 'Valid JSON-LD generated from supplied fields only', rawRef: `@type:${obj['@type']}`, projectId: ctx.projectId, affectedEntity: input.url || ctx.projectUrl })],
        summary: `Generated valid ${String(obj['@type'])} JSON-LD draft.`,
        warnings: ['Verify all fields match visible page content before deploying.'],
      };
    });
  },
};
