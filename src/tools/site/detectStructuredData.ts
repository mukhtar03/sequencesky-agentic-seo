import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import type { PageAudit } from '../../types/domain';

export const detectStructuredDataTool: ToolDefinition<{ pages: PageAudit[] }, { withSchema: number; invalidBlocks: number; types: string[]; affectedUrls: string[] }> = {
  id: 'detectStructuredData',
  name: 'Detect Structured Data',
  ownerAgent: 'technical-seo',
  description: 'Audits JSON-LD schema types and syntax errors across analyzed pages.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Deterministic JSON.parse check on extracted JSON-LD.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'browser-crawl',
  inputSchemaSummary: '{ pages: PageAudit[] }',
  outputSchemaSummary: '{ withSchema, invalidBlocks, types[], affectedUrls[] }',
  limitations: ['Validates JSON syntax & @type; full Google Rich Results eligibility needs external validator.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/site/detectStructuredData.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const okPages = (input.pages || []).filter((p) => !p.fetchError);
      const types = Array.from(new Set(okPages.flatMap((p) => p.jsonLdTypes)));
      const invalidPages = okPages.filter((p) => p.jsonLdErrors > 0);
      const invalidBlocks = okPages.reduce((sum, p) => sum + p.jsonLdErrors, 0);
      const withSchema = okPages.filter((p) => p.jsonLdTypes.length > 0).length;
      return {
        ok: true,
        data: { withSchema, invalidBlocks, types, affectedUrls: invalidPages.map((p) => p.url) },
        evidence: [makeEvidence({ sourceType: 'browser-crawl', sourceName: 'detectStructuredData', confidence: 0.95, confidenceReason: 'Parsed JSON-LD blocks directly from HTML', rawRef: `${withSchema}/${okPages.length} pages have schema; ${invalidBlocks} syntax error(s)`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: `${withSchema}/${okPages.length} pages contain JSON-LD (${types.join(', ') || 'none'}); ${invalidBlocks} invalid block(s).`,
        warnings: invalidBlocks > 0 ? [`Found ${invalidBlocks} malformed JSON-LD block(s).`] : [],
      };
    });
  },
};
