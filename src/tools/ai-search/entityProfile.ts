import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import type { PageAudit } from '../../types/domain';

export const entityProfileTool: ToolDefinition<{ brand: string; pages: PageAudit[] }, { brand: string; schemaTypes: string[]; consistentBrandMentions: number; gaps: string[] }> = {
  id: 'entityProfile',
  name: 'Entity Profile Analyzer',
  ownerAgent: 'ai-search',
  description: 'Extracts entity consistency signals (brand naming across titles/H1s/schema) from audited pages.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Derived directly from real audited page HTML.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'browser-crawl',
  inputSchemaSummary: '{ brand, pages: PageAudit[] }',
  outputSchemaSummary: '{ brand, schemaTypes[], consistentBrandMentions, gaps[] }',
  limitations: ['Does not query external knowledge graphs without API connection.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/ai-search/entityProfile.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const ok = (input.pages || []).filter((p) => !p.fetchError);
      const brandLower = (input.brand || '').toLowerCase().trim();
      const schemaTypes = Array.from(new Set(ok.flatMap((p) => p.jsonLdTypes)));
      const consistentBrandMentions = brandLower ? ok.filter((p) => `${p.title} ${p.metaDescription} ${p.h1s.join(' ')}`.toLowerCase().includes(brandLower)).length : 0;
      const gaps: string[] = [];
      if (!schemaTypes.some((t) => /Organization|LocalBusiness|Bakery|Brand/i.test(t))) gaps.push('Missing Organization / LocalBusiness JSON-LD entity declaration.');
      if (ok.some((p) => !p.lang)) gaps.push('Some pages are missing the <html lang> declaration.');
      if (brandLower && consistentBrandMentions < ok.length) gaps.push(`Brand name "${input.brand}" appears in metadata on ${consistentBrandMentions}/${ok.length} audited pages.`);
      return {
        ok: true,
        data: { brand: input.brand, schemaTypes, consistentBrandMentions, gaps },
        evidence: [makeEvidence({ sourceType: 'browser-crawl', sourceName: 'entityProfile', confidence: 0.88, confidenceReason: 'Checked titles, meta, H1s, and JSON-LD blocks directly', rawRef: `schema:${schemaTypes.join(',') || 'none'} mentions:${consistentBrandMentions}/${ok.length}`, projectId: ctx.projectId, affectedEntity: input.brand })],
        summary: `Entity check: ${schemaTypes.length} schema type(s), ${consistentBrandMentions}/${ok.length} brand mentions, ${gaps.length} gap(s).`,
        warnings: [],
      };
    });
  },
};
