import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';

export const prospectDeduplicationTool: ToolDefinition<{ domains: string[]; existingDomains?: string[]; excludedDomains?: string[] }, { unique: string[]; duplicates: string[]; blocked: string[] }> = {
  id: 'prospectDeduplication',
  name: 'Prospect Deduplication',
  ownerAgent: 'authority-pr',
  description: 'Removes duplicate domains and blocks blacklisted domains across campaigns/workspace.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Exact normalized domain deduplication.',
  requiredPermissions: ['create:campaign'],
  evidenceType: 'heuristic',
  inputSchemaSummary: '{ domains[], existingDomains?, excludedDomains? }',
  outputSchemaSummary: '{ unique[], duplicates[], blocked[] }',
  limitations: ['Normalizes www. prefix and protocol; subdomains remain distinct.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/authority/prospectDeduplication.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const norm = (d: string) => d.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
      const existing = new Set((input.existingDomains ?? []).map(norm));
      const excluded = new Set((input.excludedDomains ?? []).map(norm));
      const seen = new Set<string>();
      const unique: string[] = [];
      const duplicates: string[] = [];
      const blocked: string[] = [];
      for (const raw of input.domains ?? []) {
        const d = norm(raw);
        if (!d) continue;
        if (excluded.has(d)) blocked.push(d);
        else if (existing.has(d) || seen.has(d)) duplicates.push(d);
        else { seen.add(d); unique.push(d); }
      }
      return {
        ok: true,
        data: { unique, duplicates, blocked },
        evidence: [makeEvidence({ sourceType: 'heuristic', sourceName: 'prospectDeduplication', confidence: 1, confidenceReason: 'Exact normalized domain check', rawRef: `unique:${unique.length} dup:${duplicates.length} blocked:${blocked.length}`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: `${unique.length} new unique, ${duplicates.length} duplicate(s), ${blocked.length} excluded.`,
        warnings: [],
      };
    });
  },
};
