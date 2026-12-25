import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import type { PageAudit } from '../../types/domain';

export const detectDuplicateMetadataTool: ToolDefinition<{ pages: PageAudit[] }, { duplicateTitles: Array<{ value: string; urls: string[] }>; duplicateDescriptions: Array<{ value: string; urls: string[] }> }> = {
  id: 'detectDuplicateMetadata',
  name: 'Detect Duplicate Metadata',
  ownerAgent: 'technical-seo',
  description: 'Finds duplicate <title> tags and meta descriptions across audited pages.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Exact case-insensitive comparison within crawl set.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'browser-crawl',
  inputSchemaSummary: '{ pages: PageAudit[] }',
  outputSchemaSummary: '{ duplicateTitles[], duplicateDescriptions[] }',
  limitations: ['Compares only pages included in the current audit snapshot.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/site/detectDuplicateMetadata.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const ok = (input.pages || []).filter((p) => !p.fetchError);
      const group = (getter: (p: PageAudit) => string) => {
        const m = new Map<string, string[]>();
        for (const p of ok) {
          const v = getter(p).trim().toLowerCase();
          if (!v) continue;
          m.set(v, [...(m.get(v) ?? []), p.url]);
        }
        return Array.from(m.entries()).filter(([, urls]) => urls.length > 1).map(([value, urls]) => ({ value, urls }));
      };
      const duplicateTitles = group((p) => p.title);
      const duplicateDescriptions = group((p) => p.metaDescription);
      return {
        ok: true,
        data: { duplicateTitles, duplicateDescriptions },
        evidence: [makeEvidence({ sourceType: 'browser-crawl', sourceName: 'detectDuplicateMetadata', confidence: 0.96, confidenceReason: 'Exact metadata string comparison', rawRef: `dupTitles:${duplicateTitles.length} dupDesc:${duplicateDescriptions.length}`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: `${duplicateTitles.length} duplicate title group(s), ${duplicateDescriptions.length} duplicate description group(s).`,
        warnings: [],
      };
    });
  },
};
