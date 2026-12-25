import { makeEvidence, runWithTiming, type ToolDefinition } from '../contracts';
import type { PageAudit } from '../../types/domain';

export const detectThinContentTool: ToolDefinition<{ pages: PageAudit[]; minWords?: number }, { thinPages: Array<{ url: string; wordCount: number }> }> = {
  id: 'detectThinContent',
  name: 'Detect Thin Raw-HTML Content',
  ownerAgent: 'content-intelligence',
  description: 'Flags pages whose raw static HTML word count falls below a threshold.',
  executionMode: 'browser',
  status: 'LOCAL',
  statusReason: 'Heuristic raw-HTML word count check.',
  requiredPermissions: ['run:readonly_audit'],
  evidenceType: 'heuristic',
  inputSchemaSummary: '{ pages: PageAudit[], minWords?: number }',
  outputSchemaSummary: '{ thinPages[] }',
  limitations: ['Word count alone does not measure quality; JS-rendered apps may report lower static counts.'],
  testRef: 'tests/tools.test.ts',
  sourcePath: 'src/tools/site/detectThinContent.ts',
  async execute(input, ctx) {
    return runWithTiming(async () => {
      const minWords = input.minWords ?? 120;
      const thinPages = (input.pages || []).filter((p) => !p.fetchError && p.wordCount < minWords).map((p) => ({ url: p.url, wordCount: p.wordCount }));
      return {
        ok: true,
        data: { thinPages },
        evidence: [makeEvidence({ sourceType: 'heuristic', sourceName: 'detectThinContent', confidence: 0.7, confidenceReason: `Static HTML threshold < ${minWords} words`, rawRef: `${thinPages.length} thin page(s)`, projectId: ctx.projectId, affectedEntity: ctx.projectOrigin })],
        summary: `${thinPages.length} page(s) below ${minWords} static words.`,
        warnings: thinPages.length ? ['Confirm JS rendering before treating short pages as thin content.'] : [],
      };
    });
  },
};
